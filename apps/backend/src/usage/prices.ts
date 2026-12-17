import { db } from '../database/store';
export type Price = {
  currency: string;
  unit: 'millionTokens' | 'second';
  input: string;
  output?: string;
  hit?: string;
  period?: string;
};
export async function snapshot(provider: string, model: string, at: Date): Promise<Price | null> {
  const local = new Date(at.getTime() + 8 * 3600000);
  const hour = local.getUTCHours();
  const peak = local.getUTCDay() % 6 !== 0 && ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18));
  const [row] = await db.query(
    `select currency,unit,input,hit,output,period from model_prices,ai_settings
where provider=$1 and model=$2 and (period='all' or period=case when $3 and not ($4::date=any(holidays)) then 'peak' else 'off-peak' end)
order by period='all' limit 1`,
    [provider, model, peak, local.toISOString().slice(0, 10)],
  );
  return row || null;
}
type Raw = Record<string, any>;
export function normalize(raw?: Raw) {
  const input = raw?.prompt_tokens ?? raw?.input_tokens ?? null;
  const output = raw?.completion_tokens ?? raw?.output_tokens ?? null;
  const hit = raw?.prompt_cache_hit_tokens ?? raw?.prompt_tokens_details?.cached_tokens ?? null;
  const miss = raw?.prompt_cache_miss_tokens ?? (hit != null && input != null ? input - hit : null);
  return {
    input,
    output,
    total: raw?.total_tokens ?? (input != null && output != null ? input + output : null),
    hit,
    miss,
    reasoning: raw?.completion_tokens_details?.reasoning_tokens ?? null,
  };
}
// Prices have at most six decimal places. Keep trillionths until display.
export function estimate(price: Price | null, raw?: Raw, durationMs?: number) {
  if (!price) return null;
  const micros = (v: string) => BigInt(v.split('.')[0] + (v.split('.')[1] || '').padEnd(6, '0'));
  let units: bigint;
  if (price.unit === 'second') {
    if (durationMs == null) return null;
    units = BigInt(durationMs) * micros(price.input) * 1000n;
  } else {
    const { input, output, hit, miss } = normalize(raw);
    if (input == null || output == null || !price.output || (price.hit && (hit == null || miss == null)))
      return null;
    units =
      BigInt(price.hit ? miss : input) * micros(price.input) + BigInt(output) * micros(price.output);
    if (price.hit) units += BigInt(hit) * micros(price.hit);
  }
  return units / 1000000000000n + '.' + (units % 1000000000000n).toString().padStart(12, '0');
}
