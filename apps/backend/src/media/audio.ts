import { budget } from '../operations/quota';
import { mkdir, link, readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
const root = resolve(process.env.AUDIO_DIR || 'audio');
export const file = (key: string) => resolve(root, key);
export async function upload(key: string, q: any) {
  await mkdir(file(key.split('/')[0]), { recursive: true });
  const temp = file(key + '.' + randomUUID());
  try {
    await pipeline(q, createWriteStream(temp));
    await link(temp, file(key)).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
  } finally {
    await rm(temp, { force: true });
  }
}
export async function transcribe(
  key: string,
  parts: Record<string, string>,
  save: (part: string, text: string) => Promise<boolean>,
) {
  const env = process.env;
  if (!env.ASR_KEY) throw Error('ASR');
  const dir = await mkdtemp(tmpdir() + '/nota-');
  try {
    await promisify(execFile)(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        file(key),
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-b:a',
        '48k',
        '-f',
        'segment',
        '-segment_time',
        '600',
        dir + '/%06d.mp3',
      ],
      { timeout: 300000 },
    );
    let text = '';
    for (const part of (await readdir(dir)).sort()) {
      if (parts[part] !== undefined) {
        text += parts[part] + '\n';
        continue;
      }
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(await readFile(dir + '/' + part))], { type: 'audio/mpeg' }),
        part,
      );
      form.append('model', env.ASR_MODEL || 'whisper-large-v3-turbo');
      await budget();
      const res = await fetch(env.ASR_URL || 'https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        body: form,
        headers: { Authorization: 'Bearer ' + env.ASR_KEY },
        signal: AbortSignal.timeout(120000),
      });
      if (!res.ok) throw Error('ASR');
      const segment = ((await res.json()) as { text: string }).text;
      if (typeof segment !== 'string' || !(await save(part, segment))) throw Error('ASR checkpoint');
      text += segment + '\n';
    }
    if (!text.trim()) throw Error('ASR');
    return text.trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
