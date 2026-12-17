import type { Job } from './lease';
import { EntityManager } from 'typeorm';
import { day } from '../database/store';
export async function finish(m: EntityManager, j: Job, state: string) {
  if (j.billing === 'reserved') {
    j.billing = state === 'failed' && !j.ctx.effect ? 'released' : 'committed';
    if (j.billing === 'released')
      await m.query('update buckets set used=used-1 where u=$1 and day=$2', [j.u, j.day]);
    await m.query(
      "update usage_reservations set status=$2 where operation_id=$1 and status='reserved'",
      [j.id, j.billing],
    );
  }
  await m.query('update jobs set ended=now(),state=$2,billing=$3,ctx=$4,lease=now() where id=$1', [
    j.id,
    state,
    j.billing,
    j.ctx,
  ]);
}
export async function reserve(m: EntityManager, j: Job, pro: boolean) {
  if (j.billing !== 'committed') {
    const [row] = await m.query(`select ${day} as today`);
    if (!pro) {
      const rows = await m.query(
        'insert into buckets values($1,$2,1) on conflict(u,day) do update set used=buckets.used+1 where buckets.used<10 returning used',
        [j.u, row.today],
      );
      if (!rows.length) {
        await finish(m, j, 'blocked');
        return false;
      }
    }
    await m.query('insert into usage_reservations(operation_id,bucket_day,status) values($1,$2,$3)', [
      j.id,
      row.today,
      pro ? 'committed' : 'reserved',
    ]);
    await m.query('update jobs set day=$2,billing=$3 where id=$1', [
      j.id,
      row.today,
      pro ? 'committed' : 'reserved',
    ]);
  }
  await m.query("update jobs set state='queued',tries=0,lease=now(),ctx=$2 where id=$1", [j.id, j.ctx]);
  return true;
}
export async function budget(manager: EntityManager) {
  const rows = await manager.query(
    `insert into spending select ${day},1 from ai_settings where daily_calls>0 on conflict(day) do update set calls=spending.calls+1 where spending.calls<(select daily_calls from ai_settings) returning calls`,
    [],
  );
  if (!rows.length) throw Error('global budget');
}
