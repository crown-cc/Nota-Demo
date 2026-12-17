import { audioRoot } from '../config';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { mkdir, link, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
import { db, lock } from '../database/store';
const root = resolve(audioRoot);
export const exec = promisify(execFile);
export const limits = { probe: 60000, decode: 600000, segment: 285, timeout: 240000 };
const formats: Record<string, string> = {
  wav: 'wav',
  mp3: 'mpeg',
  mov: 'mp4',
  matroska: 'webm',
  ogg: 'ogg',
  flac: 'flac',
  aac: 'aac',
  amr: 'amr',
  asf: 'x-ms-wma',
  avi: 'x-msvideo',
  mpeg: 'mpeg',
  aiff: 'aiff',
};
export async function probe(path: string) {
  try {
    const { stdout } = await exec(
      'ffprobe',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-show_entries',
        'stream=codec_type,codec_name:format=format_name,duration,size',
        '-of',
        'json',
        path,
      ],
      { timeout: limits.probe },
    );
    const { format, streams } = JSON.parse(stdout);
    const mime = formats[format.format_name.split(',')[0]];
    if (!mime || !streams.some((s) => s.codec_type === 'audio' && s.codec_name)) throw Error();
    let duration = Math.round(+format.duration * 1000);
    if (!duration) {
      const { stdout } = await exec(
        'ffmpeg',
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-i',
          path,
          '-map',
          '0:a:0',
          '-c',
          'copy',
          '-progress',
          'pipe:1',
          '-f',
          'null',
          '-',
        ],
        { timeout: limits.decode },
      );
      duration = Math.round(Number([...stdout.matchAll(/out_time_us=(\d+)/g)].at(-1)?.[1]) / 1000);
    }
    if (!(duration > 0)) throw Error();
    return { mime: 'audio/' + mime, bytes: Number(format.size), duration };
  } catch {
    throw new BadRequestException('音频损坏或格式不受支持');
  }
}
class LocalStorage {
  path(u: string, id: string) {
    return resolve(root, z.string().uuid().parse(u), z.string().uuid().parse(id));
  }
  async save(u: string, id: string, body: NodeJS.ReadableStream) {
    const path = this.path(u, id);
    await mkdir(resolve(root, u), { recursive: true });
    const temp = path + '.' + randomUUID() + '.tmp';
    try {
      const digest = createHash('sha256');
      body.on('data', (chunk) => digest.update(chunk));
      await pipeline(body, createWriteStream(temp, { mode: 0o600 }));
      const sha = digest.digest('hex');
      const { mime, bytes, duration } = await probe(temp);
      await db.transaction(async (m) => {
        await lock(m, u);
        const [row] = await m.query(
          'select sha,status from audio_files where u=$1 and id=$2 for update',
          [u, id],
        );
        if (row && (row.sha !== sha || row.status === 'deleted')) throw new ConflictException();
        await link(temp, path).catch(async (e) => {
          if (e.code !== 'EEXIST') throw e;
          if (!row) {
            const prior = createHash('sha256');
            for await (const chunk of createReadStream(path)) prior.update(chunk);
            if (prior.digest('hex') !== sha) throw new ConflictException();
          }
        });
        if (!row)
          await m.query(
            'insert into audio_files(u,id,path,mime,bytes,duration_ms,sha) values($1,$2,$3,$4,$5,$6,$7)',
            [u, id, u + '/' + id, mime, bytes, duration, sha],
          );
      });
      return { id, mime, bytes, duration };
    } finally {
      await rm(temp, { force: true });
    }
  }
  async read(u: string, id: string) {
    const path = this.path(u, id);
    const [row] = await db.query(
      "select * from audio_files where u=$1 and id=$2 and status<>'deleted'",
      [u, id],
    );
    if (!row || !(await stat(path).catch(() => null))) throw new NotFoundException();
    return { ...row, path };
  }
  async cleanup() {
    const rows = await db.query(
      "update audio_files set status='deleted' where status='deleted' or (note is null and created<now()-interval '24 hours') returning u,id",
    );
    for (const { u, id } of rows[0]) {
      await rm(this.path(u, id), { force: true });
      await db.query("delete from audio_files where u=$1 and id=$2 and status='deleted'", [u, id]);
    }
  }
  async indexExisting() {
    const rows = await db.query(
      `select i.u,i.id note,i.d->'audio'->>'id' id from items i where i.k='notes' and i.d->'audio'->>'id' is not null and not exists(select 1 from audio_files a where a.u=i.u and a.note=i.id)`,
    );
    for (const { u, id, note } of rows)
      try {
        const { mime, bytes, duration } = await probe(this.path(u, id));
        await db.query(
          "insert into audio_files(u,id,path,mime,bytes,duration_ms,note,status) values($1,$2,$3,$4,$5,$6,$7,'saved') on conflict do nothing",
          [u, id, u + '/' + id, mime, bytes, duration, note],
        );
      } catch {
        console.warn(JSON.stringify({ id, error: 'audio_index_failed' }));
      }
  }
}
export const storage = new LocalStorage();
