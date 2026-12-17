import '../config';
import { DataSource, EntityManager } from 'typeorm';
import { readFileSync } from 'node:fs';
import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
export const db = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL || 'postgres://localhost/nota_builder',
  synchronize: false,
});
export async function init() {
  await db.initialize();
  await db.transaction(async (m) => {
    await m.query('select pg_advisory_xact_lock(616003)');
    await m.query(
      'create table if not exists migrations(version text primary key, installed timestamptz default now())',
    );
    for (const version of [
      '001-initial',
      '002-integrity',
      '003-media-usage',
      '004-settings',
      '005-push',
    ]) {
      const rows = await m.query(
        'insert into migrations(version) values($1) on conflict do nothing returning version',
        [version],
      );
      if (rows.length)
        await m.query(readFileSync(__dirname + '/../../migrations/' + version + '.sql', 'utf8'));
    }
  });
}
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const day = "to_char(clock_timestamp() at time zone 'Asia/Shanghai','YYYY-MM-DD')";
export async function lock(m: EntityManager, u: string) {
  await m.query('select id from accounts where id=$1 for update', [u]);
}
export async function get(m: EntityManager, u: string, k: string, id: string) {
  const [r] = await m.query('select d from items where u=$1 and k=$2 and id=$3 for update', [u, k, id]);
  if (!r) throw new ConflictException();
  return r.d;
}
export async function put(m: EntityManager, u: string, k: string, d: any) {
  await m.query(
    'insert into items(u,k,id,d) values($1,$2,$3,$4) on conflict(u,k,id) do update set d=excluded.d',
    [u, k, d.id, d],
  );
  await m.query('insert into events(u,k,item,body) values($1,$2,$3,$4)', [
    u,
    k,
    d.id,
    { status: d.status, step: d.agentTrace?.at(-1) },
  ]);
}
