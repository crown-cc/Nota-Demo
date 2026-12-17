import { audioRoot } from '../config';
import { randomUUID } from 'node:crypto';
import { db } from '../database/store';
import { budget } from '../operations/quota';
import type { Lease } from '../operations/lease';
import { estimate, normalize, snapshot } from './prices';
import { mkdir, writeFile, readdir, unlink, readFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
const spool = resolve(audioRoot, '.usage');
type Meta = {
  run: string;
  provider: string;
  model: string;
  kind: string;
  step: number;
  part?: number;
  bytes?: number;
  audioMs?: number;
};
export type Receipt = { raw?: Record<string, any>; providerId?: string };
export async function settle(values: unknown[]) {
  await db.query(
    `update ai_requests set ended=$2,ms=$3,status=$4,error=$5,provider_id=$6,
 raw=$7,input=$8,output=$9,total=$10,hit=$11,miss=$12,reasoning=$13,cost=$14
 where id=$1 and ended is null`,
    values,
  );
}
export async function recoverUsage() {
  await mkdir(spool, { recursive: true });
  for (const file of await readdir(spool)) {
    if (!file.endsWith('.json')) continue;
    const path = resolve(spool, file);
    await settle(JSON.parse(await readFile(path, 'utf8')));
    await unlink(path);
  }
  await db.query(
    `update ai_requests set status='interrupted' where status='running' and started<now()-interval '6 minutes'`,
  );
}
export async function measured<T>(job: Lease, meta: Meta, call: (receipt: Receipt) => Promise<T>) {
  const id = randomUUID(),
    start = new Date(),
    price = await snapshot(meta.provider, meta.model, start);
  await db.transaction(async (m) => {
    await budget(m);
    await m.query(
      `insert into ai_requests(id,u,operation,note,run,provider,model,kind,step,retry,started,price,audio_ms,bytes,part)
 select $1,$2,$3,$4,$5,$6,$7,$8,$9,count(*)::int,$10,$11,$12,$13,$14 from ai_requests
 where operation=$3 and kind=$8 and step=$9`,
      [
        id,
        job.u,
        job.id,
        job.k === 'notes' ? job.item : null,
        meta.run,
        meta.provider,
        meta.model,
        meta.kind,
        meta.step,
        start,
        price,
        meta.audioMs,
        meta.bytes,
        meta.part,
      ],
    );
  });
  const receipt: Receipt = {};
  let error: string | null = null;
  try {
    return await call(receipt);
  } catch (e) {
    error = String(e.statusCode || e.name || 'request_failed');
    throw e;
  } finally {
    const end = new Date(),
      ms = +end - +start;
    try {
      const raw = receipt.raw;
      const { input, output, total, hit, miss, reasoning } = normalize(raw);
      let cost: string | null = null;
      try {
        cost = estimate(price, raw, meta.audioMs);
      } catch {
        console.error(JSON.stringify({ id, error: 'pricing_failed' }));
      }
      const values = [
        id,
        end,
        ms,
        error ? 'failed' : 'succeeded',
        error,
        receipt.providerId,
        raw,
        input,
        output,
        total,
        hit,
        miss,
        reasoning,
        cost,
      ];
      console.log(JSON.stringify({ id, model: meta.model, ms, total, cost, error }));
      try {
        await settle(values);
      } catch {
        await mkdir(spool, { recursive: true });
        const path = resolve(spool, id);
        await writeFile(path, JSON.stringify(values), { mode: 0o600 });
        await rename(path, path + '.json');
      }
    } catch {
      console.error(JSON.stringify({ id, error: 'usage_write_failed' }));
    }
  }
}
