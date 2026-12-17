import { test, expect } from 'vitest';
import { estimate, normalize } from '../src/usage/prices';
import { parseStream, merge } from '../src/media/bailian';
import { exec, probe } from '../src/media/storage';
import { segment } from '../src/media/audio';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
test('unknown usage, fixed point and time prices', () => {
  expect(normalize().total).toBeNull();
  expect(estimate({ unit: 'second', input: '0.01', currency: 'USD' }, undefined, 1500)).toBe(
    '0.015000000000',
  );
  const price = {
    unit: 'millionTokens' as const,
    currency: 'CNY',
    input: '1',
    hit: '0.02',
    output: '4',
  };
  expect(
    estimate(price, { prompt_tokens: 2073, completion_tokens: 1, prompt_cache_hit_tokens: 1792 }),
  ).toBe('0.000320840000');
  expect(estimate(price, { prompt_tokens: 12, completion_tokens: 7 })).toBeNull();
});
test('cumulative SSE handles repeated sentences, speaker timestamps and final usage', async () => {
  const raw = { input_tokens: 100, output_tokens: 27, total_tokens: 127 };
  const sentence = {
    sentence_id: 1,
    begin_time: 5,
    end_time: 900,
    text: '明天见。',
    speaker_id: 2,
    words: [{ begin_time: 5, end_time: 10 }],
  };
  const data = ['明天', '明天见。', '明天见。']
    .map(
      (text, i) =>
        'data: ' +
        JSON.stringify({
          output: { text, sentences: [sentence] },
          request_id: 'a',
          usage: i === 2 ? raw : undefined,
        }),
    )
    .join('\r\n\r\n');
  const receipt = {};
  const part = await parseStream(new Response(data), receipt, async () => {});
  expect(receipt).toEqual({ providerId: 'a', raw });
  expect(part.sentences).toHaveLength(1);
  const merged = merge([
    { ...part, offset: 0 },
    { ...part, offset: 500 },
    { ...part, offset: 2000 },
  ]);
  expect(merged.text).toBe('明天见。明天见。');
  expect(merged.sentences[1].words[0].begin_time).toBe(2005);
  expect(merged.sentences[1].speaker_id).toBe(2);
  await expect(
    parseStream(
      new Response('data: {"output":{"sentence":{"text":"a","sentence_end":false}}}'),
      {},
      async () => {},
    ),
  ).rejects.toThrow();
});
test('ffmpeg splits locally and preserves absolute offsets', async () => {
  const dir = await mkdtemp(tmpdir() + '/nota-test-');
  try {
    const path = dir + '/sample.wav';
    await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=5', path]);
    expect((await probe(path)).duration).toBe(5000);
    const list = await segment(path, dir, 2);
    expect(list).toHaveLength(3);
    expect(list[1].offset).toBeGreaterThanOrEqual(2000);
    expect(list[2].offset).toBeLessThan(4100);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
