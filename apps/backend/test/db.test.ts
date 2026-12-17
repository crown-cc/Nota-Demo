import { test, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db } from '../src/database/store';
import { finish } from '../src/operations/quota';
import { command } from '../src/workspace/commands';
import { server } from '../src/main';
import { work } from '../src/operations/worker';
import { due } from '../src/workspace/reminders';
let app;
beforeAll(async () => {
  if (!process.env.DATABASE_URL?.endsWith('/nota_test')) throw Error('use nota_test');
  app = await server();
});
afterAll(async () => {
  await app?.close();
  if (db.isInitialized) await db.destroy();
});
async function account() {
  const [user] = await db.query("insert into accounts(profile) values('{}') returning id");
  return user;
}
const note = [{ source: 'text', rawText: '记录' }];
test('50 distinct, 10 reservations and 40 preserved', async () => {
  const u = await account();
  await Promise.all(Array.from({ length: 50 }, () => command(u, 'create', note, randomUUID())));
  const rows = await db.query('select * from jobs where u=$1', [u.id]);
  expect(rows).toHaveLength(50);
  expect(rows.filter((x) => x.billing === 'reserved')).toHaveLength(10);
  await db.query("update jobs set state='blocked' where u=$1", [u.id]);
});
test('50 replays, expired lease, one charge and action group', async () => {
  const u = await account(),
    key = randomUUID();
  const ids = await Promise.all(Array.from({ length: 50 }, () => command(u, 'create', note, key)));
  expect(new Set(ids).size).toBe(1);
  await expect(command(u, 'create', [{ ...note[0], rawText: '不同' }], key)).rejects.toThrow();
  const pending = ['create_todo', 'create_reminder'].map((name) => ({
    name,
    id: randomUUID(),
    input: { title: 'test', remindAt: new Date(0).toISOString() },
  }));
  await db.query("update jobs set state='running',lease=now()-interval '1 minute',ctx=$2 where u=$1", [
    u.id,
    { pending: [...pending, ...pending], done: true },
  ]);
  await work();
  await Promise.all([due(), due()]);
  expect((await db.query('select k from items where u=$1', [u.id])).map((x) => x.k).sort()).toEqual([
    'notes',
    'notifications',
    'reminders',
    'todos',
  ]);
  expect((await db.query('select used from buckets where u=$1', [u.id]))[0].used).toBe(1);
  await expect(command(await account(), 'toggleArchiveNote', [ids[0]], randomUUID())).rejects.toThrow();
});
test('release original day', async () => {
  const u = await account();
  await command(u, 'create', note, randomUUID());
  await db.query("update buckets set day='2000-01-01' where u=$1", [u.id]);
  await db.query("update jobs set day='2000-01-01' where u=$1", [u.id]);
  await db.transaction(async (m) => {
    const [j] = await m.query('select * from jobs where u=$1 for update', [u.id]);
    await finish(m, j, 'failed');
  });
  expect((await db.query('select used from buckets where u=$1', [u.id]))[0].used).toBe(0);
});
test('unauthorized', async () => {
  await request(app.getHttpServer()).get('/api/notes').expect(401);
});
test('clarification replay, partial settlement and continued work', async () => {
  const user = await account();
  const id = await command(user, 'create', note, randomUUID());
  const call = { name: 'ask_user', id: randomUUID(), input: { question: '几点？', quickOptions: [] } };
  await db.query('update jobs set ctx=$1 where item=$2', [{ pending: [call] }, id]);
  await work();
  const key = randomUUID();
  await Promise.all([1, 2].map(() => command(user, 'reply', [id, '明早八点'], key)));
  await db.query('update jobs set ctx=ctx||$1::jsonb where item=$2', [{ effect: true }, id]);
  await command(user, 'stop', [id], randomUUID());
  await command(user, 'retry', [id], randomUUID());
  const [row] = await db.query('select * from jobs where item=$1', [id]);
  expect(row.ctx.reply).toBe('明早八点');
  expect(row.billing).toBe('committed');
  expect((await db.query('select used from buckets where u=$1', [user.id]))[0].used).toBe(1);
  await command(user, 'stop', [id], randomUUID());
});
test('manual actions and login isolation', async () => {
  const agent = request.agent(app.getHttpServer());
  const email = randomUUID() + '@example.org';
  const body = { email, password: randomUUID(), register: true };
  await agent.post('/api/login').set('x-nota', '1').send(body).expect(200);
  await agent.post('/api/createManualTodo').set('x-nota', '1').send(['第一项']).expect(200);
  const { body: todos } = await agent.get('/api/todos').expect(200);
  expect(todos).toHaveLength(1);
  const other = request.agent(app.getHttpServer());
  await other
    .post('/api/login')
    .set('x-nota', '1')
    .send({ ...body, email: randomUUID() + '@example.org' })
    .expect(200);
  await other.get('/api/todos').expect(200, []);
  await other.post('/api/toggleTodo').set('x-nota', '1').send([todos[0].id]).expect(409);
  await agent.post('/api/logout').set('x-nota', '1').send({}).expect(200);
  await agent.get('/api/todos').expect(401);
});
test('expired worker loses write authority after reclaim', async () => {
  const { claim, checkpoint } = await import('../src/operations/lease');
  const user = await account();
  const id = await command(user, 'create', note, randomUUID());
  const first = await claim();
  expect(first.item).toBe(id);
  await db.query("update jobs set lease=now()-interval '5 seconds' where item=$1", [id]);
  const second = await claim();
  expect(second.fence).toBeGreaterThan(first.fence);
  let writes = 0;
  await checkpoint(first, () => writes++);
  await checkpoint(second, () => writes++);
  expect(writes).toBe(1);
  await command(user, 'stop', [id], randomUUID());
  expect(
    (await db.query('select status from usage_reservations where operation_id=$1', [first.id]))[0]
      .status,
  ).toBe('released');
});
test('process dies after committed todo, second worker restores reminder without duplication', async () => {
  const { spawnSync } = await import('node:child_process');
  const user = await account();
  const id = await command(user, 'create', note, randomUUID());
  const pending = [
    { name: 'create_todo', input: { title: '核对金额' }, id: randomUUID() },
    {
      name: 'create_reminder',
      input: { title: '回电', remindAt: '2030-01-01T08:00:00Z' },
      id: randomUUID(),
    },
  ];
  await db.query('update jobs set ctx=$1 where item=$2', [{ done: true, pending, results: [] }, id]);
  const child = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '-e',
      `
const {init}=require('./apps/backend/src/database/store.ts')
const {claim,checkpoint}=require('./apps/backend/src/operations/lease.ts')
const {executeTool}=require('./apps/backend/src/agent/tools.ts')
init().then(async()=>{
const j=await claim()
await checkpoint(j,(job,note,m)=>executeTool(m,job,note,job.ctx.pending.shift()))
process.kill(process.pid,'SIGKILL')
})`,
    ],
    { timeout: 6000, encoding: 'utf8' },
  );
  expect(child.signal, child.stderr).toBe('SIGKILL');
  expect(await db.query("select id from items where u=$1 and k='todos'", [user.id])).toHaveLength(1);
  await db.query("update jobs set lease=now()-interval '1 second' where item=$1", [id]);
  await work();
  expect((await db.query('select k from items where u=$1', [user.id])).map((x) => x.k).sort()).toEqual([
    'notes',
    'reminders',
    'todos',
  ]);
  expect(
    await db.query(
      "select id from usage_reservations where operation_id=(select id from jobs where item=$1) and status='committed'",
      [id],
    ),
  ).toHaveLength(1);
}, 10000);
test('SSE resumes after Last-Event-ID without replaying acknowledged events', async () => {
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api';
  const res = await fetch(base + '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nota': '1' },
    body: JSON.stringify({
      email: randomUUID() + '@example.org',
      password: randomUUID(),
      register: true,
    }),
  });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  async function readNext(cursor: string) {
    const controller = new AbortController();
    const response = await fetch(base + '/events', {
      headers: { cookie, 'last-event-id': cursor },
      signal: controller.signal,
    });
    try {
      const text = new TextDecoder().decode((await response.body.getReader().read()).value);
      return text.match(/id: (\d+)/)[1];
    } finally {
      controller.abort();
    }
  }
  const write = () =>
    fetch(base + '/createManualTodo', {
      method: 'POST',
      headers: { cookie, 'x-nota': '1', 'content-type': 'application/json' },
      body: JSON.stringify(['SSE']),
    });
  await write();
  const one = await readNext('0');
  await write();
  expect(Number(await readNext(one))).toBeGreaterThan(Number(one));
});
