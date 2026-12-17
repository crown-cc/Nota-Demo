import { EntityManager } from 'typeorm';
import { db, get, lock, put } from '../database/store';

export type Lease = { id: string; u: string; k: 'notes' | 'queryHistory'; item: string; fence: number };
export type Job = Lease & {
  tz: string;
  day: string;
  billing: 'reserved' | 'committed' | 'released';
  tries: number;
  ctx: Record<string, any>;
};

export async function claim(): Promise<Lease | undefined> {
  const [[job]] = await db.query(`
 update jobs set state='running',started=coalesce(started,now()),ended=null,lease=now()+interval '90 seconds',fence=fence+1
 where id=(
   select id from jobs
   where state in ('queued','running') and lease<=now()
   order by lease for update skip locked limit 1
 ) returning id,u,k,item,fence`);
  return job;
}
export function renew(job: Lease) {
  return setInterval(
    () =>
      db
        .query(
          `
 update jobs set lease=now()+interval '90 seconds'
 where id=$1 and fence=$2 and state='running' and lease>clock_timestamp()`,
          [job.id, job.fence],
        )
        .catch((error) => console.error(JSON.stringify({ job: job.id, error: error.name }))),
    20000,
  );
}

// No model or ASR calls in this transaction. A reclaimed worker loses write access.
export async function checkpoint<T>(
  job: Lease,
  fn: (job: Job, resource: any, manager: EntityManager) => T | Promise<T>,
) {
  return db.transaction(async (m) => {
    await lock(m, job.u);
    const [j] = await m.query(
      `
 select jobs.*,profile->>'timezone' tz
 from jobs join accounts a on a.id=u
 where jobs.id=$1 and fence=$2 and state='running'
 and lease>clock_timestamp() for update of jobs`,
      [job.id, job.fence],
    );
    if (!j) return;
    const resource = await get(m, j.u, j.k, j.item);
    const before = JSON.stringify(resource);
    const out = await fn(j, resource, m);
    if (before !== JSON.stringify(resource)) await put(m, j.u, j.k, resource);
    await m.query('update jobs set ctx=$2 where id=$1', [j.id, j.ctx]);
    return out;
  });
}
