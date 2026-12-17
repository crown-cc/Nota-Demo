import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { exec, storage, limits } from './storage';
import { merge, recognize, connection, Part } from './bailian';
import { measured } from '../usage/record';
import { settings } from '../database/settings';
import { Lease, checkpoint } from '../operations/lease';
import { db } from '../database/store';

export async function segment(path: string, dir: string, seconds = limits.segment) {
  await exec(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-i',
      path,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '48k',
      '-threads',
      '1',
      '-f',
      'segment',
      '-segment_time',
      String(seconds),
      '-segment_list',
      dir + '/parts.csv',
      dir + '/%06d.mp3',
    ],
    { timeout: limits.decode },
  );
  return (await readFile(dir + '/parts.csv', 'utf8'))
    .trim()
    .split('\n')
    .map((line) => {
      const [file, start, end] = line.split(',');
      return {
        file: dir + '/' + file,
        offset: Math.round(+start * 1000),
        duration: Math.round((+end - +start) * 1000),
      };
    });
}
export async function transcribe(job: Lease, id: string, run: string) {
  const { asr_model: asrModel } = await settings();
  const row = await storage.read(job.u, id);
  const dir = await mkdtemp(tmpdir() + '/nota-');
  try {
    const cached = await db.query('select part,result from audio_parts where u=$1 and id=$2', [
      job.u,
      id,
    ]);
    const parts: Part[] = [];
    const segments = await segment(row.path, dir);
    for (const [index, { file, offset, duration }] of segments.entries()) {
      const saved = cached.find((r) => r.part === index);
      if (saved) {
        parts.push(saved.result);
        continue;
      }
      connection();
      const audio = await readFile(file);
      if (
        !(await checkpoint(job, async (j, d, m) => {
          await m.query("update audio_files set status='transcribing' where u=$1 and id=$2", [j.u, id]);
          return true;
        }))
      )
        throw Error('lost lease');
      const result = await measured(
        job,
        {
          run,
          kind: 'asr',
          model: asrModel,
          provider: 'bailian',
          step: index + 1,
          part: index + 1,
          bytes: audio.length,
          audioMs: Math.max(0, Math.min(duration, Number(row.duration_ms) - offset)),
        },
        (r) =>
          recognize(asrModel, audio, r, async (text) => {
            await checkpoint(job, (_, d) => {
              d.asrPreview = parts.map((p) => p.text).join('') + text;
            });
          }),
      );
      const part = { ...result, offset };
      if (
        !(await checkpoint(job, async (j, d, m) => {
          await m.query('insert into audio_parts values($1,$2,$3,$4,$5) on conflict do nothing', [
            j.u,
            id,
            index,
            offset,
            part,
          ]);
          return true;
        }))
      )
        throw Error('lost lease');
      parts.push(part);
    }
    const merged = merge(parts);
    if (!merged.text.trim()) throw Error('empty transcript');
    await checkpoint(job, async (j, d, m) => {
      d.transcript = merged.text;
      delete d.asrPreview;
      d.sentences = merged.sentences.map(({ words, ...sentence }) => sentence);
      await m.query("update audio_files set status='recognized' where u=$1 and id=$2", [j.u, id]);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
