import type { Receipt } from '../usage/record';
import { credentials } from '../config';
import { limits } from './storage';
type Sentence = {
  sentence_id: number;
  begin_time: number;
  end_time: number;
  text: string;
  speaker_id?: number;
  sentence_end?: boolean;
  words?: Sentence[];
};
export type Part = { text: string; sentences: Sentence[]; offset: number };
export function merge(parts: Part[]) {
  let text = '';
  const sentences = [];
  for (const part of parts) {
    const shift = (s: Sentence) => ({
      ...s,
      begin_time: s.begin_time + part.offset,
      end_time: s.end_time == null ? null : s.end_time + part.offset,
    });
    const overlap = sentences.length && sentences.at(-1).end_time > part.offset;
    let duplicate = 0;
    if (overlap)
      for (let i = Math.min(80, text.length, part.text.length); i >= 2; i--)
        if (text.endsWith(part.text.slice(0, i))) {
          duplicate = i;
          break;
        }
    text += part.text.slice(duplicate);
    for (const s of part.sentences) {
      const prev = sentences.at(-1);
      if (prev && prev.end_time > part.offset + s.begin_time && prev.text === s.text) continue;
      sentences.push({ ...shift(s), words: s.words?.map(shift) });
    }
  }
  return { text, sentences };
}
export async function parseStream(
  response: Response,
  receipt: Receipt,
  progress: (text: string) => Promise<void>,
) {
  if (!response.ok) {
    const failure = (await response.json().catch(() => ({}))) as any;
    receipt.providerId = failure.request_id;
    throw Object.assign(Error('ASR'), { statusCode: response.status, code: failure.code });
  }
  const sentences = new Map<number, Sentence>();
  let buffer = '',
    text = '',
    last = 0;
  const consume = async (line: string) => {
    if (!line.startsWith('data:') && !line.startsWith('{')) return;
    const data = line.replace(/^data:\s*/, '').trim();
    if (!data || data === '[DONE]') return;
    const frame = JSON.parse(data);
    if (frame.request_id) receipt.providerId = frame.request_id;
    if (frame.usage) receipt.raw = frame.usage;
    if (frame.code) throw Object.assign(Error('ASR'), { code: String(frame.code).slice(0, 64) });
    const out = frame.output;
    if (!out) return;
    if (out.text) text = out.text;
    for (const s of out.sentences ?? (out.sentence ? [out.sentence] : []))
      sentences.set(s.sentence_id, s);
    if (text && Date.now() - last > 900) {
      last = Date.now();
      await progress(text);
    }
  };
  const decoder = new TextDecoder();
  for await (const chunk of response.body as any) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines) await consume(line.trim());
  }
  await consume((buffer + decoder.decode()).trim());
  const list = [...sentences.values()];
  if (!text) text = list.map((s) => s.text).join('');
  if (list.at(-1)?.sentence_end === false || (!text.trim() && !receipt.raw))
    throw Error('ASR incomplete');
  return { text, sentences: list };
}
export function connection() {
  const base = new URL(credentials.bailianURL || 'https://invalid.local');
  const workspace = base.hostname.split('.')[0];
  if (base.origin !== 'https://' + workspace + '.cn-beijing.maas.aliyuncs.com')
    throw Error('ASR configuration');
  const key = credentials.bailian;
  if (!workspace || !/^[a-z0-9-]+$/i.test(workspace) || !key) throw Error('ASR configuration');
  return {
    url:
      'https://' +
      workspace +
      '.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    key,
  };
}
export async function recognize(
  asrModel: string,
  audio: Buffer,
  receipt: Receipt,
  progress: (text: string) => Promise<void>,
) {
  const { url, key } = connection();
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(limits.timeout),
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      'X-DashScope-SSE': 'enable',
    },
    body: JSON.stringify({
      model: asrModel,
      input: {
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'input_audio',
                input_audio: { data: 'data:audio/mpeg;base64,' + audio.toString('base64') },
              },
            ],
          },
        ],
      },
      parameters: { format: 'mp3', sample_rate: '16000', speaker_diarization_enabled: true },
    }),
  });
  return parseStream(response, receipt, progress);
}
