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
import { measured, settle } from '../src/usage/record';
import { storage, exec } from '../src/media/storage';
import { tmpdir } from 'node:os';
import { rm, readFile } from 'node:fs/promises';
async function login() {
  const agent = request.agent(app.getHttpServer());
  const email = randomUUID() + '@example.org';
  await agent
    .post('/api/login')
    .set('x-nota', '1')
    .send({ email, password: randomUUID(), register: true })
    .expect(200);
  const { body: user } = await agent.get('/api/user');
  return { agent, user };
}
test('failed calls, replay and refund are independent of pricing snapshots', async () => {
  const { agent, user } = await login();
  const id = await command(user, 'create', note, randomUUID());
  const [job] = await db.query('select * from jobs where item=$1', [id]);
  const meta = {
    run: randomUUID(),
    kind: 'asr',
    provider: 'bailian',
    model: 'qwen-audio-3.1-asr-flash',
    step: 1,
    audioMs: 15000,
    part: 1,
    bytes: 10000,
  };
  await expect(
    measured(job, meta, async (r) => {
      r.raw = { input_tokens: 100, output_tokens: 10, total_tokens: 110 };
      throw Error('failed');
    }),
  ).rejects.toThrow();
  await measured(job, meta, async (r) => {
    r.raw = { input_tokens: 200, output_tokens: 20, total_tokens: 220 };
  });
  const [first] = await db.query('select * from ai_requests where operation=$1 order by started', [
    job.id,
  ]);
  await settle([
    first.id,
    new Date(),
    2,
    'failed',
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  await command(user, 'stop', [id], randomUUID());
  const { body: detail } = await agent.get('/api/usage/' + job.id).expect(200);
  expect(detail.requests).toHaveLength(2);
  expect(detail.requests[1].retry).toBe(1);
  expect(detail.tokens).toBe('330');
  expect(detail.cost).toBe('0.000321000000');
  expect((await agent.get('/api/quota')).body.used).toBe(0);
  expect((await agent.get('/api/usage')).body.periods[0].operations).toBe(1);
  const other = await login();
  await other.agent.get('/api/usage/' + job.id).expect(404);
  expect((await other.agent.get('/api/usage')).body.operations).toHaveLength(0);
});
test('authenticated audio lifecycle, content validation and range', async () => {
  const { agent, user } = await login(),
    other = await login(),
    id = randomUUID();
  const endpoint = '/api/audio/' + id;
  await agent
    .put(endpoint)
    .set('x-nota', '1')
    .set('Content-Type', 'audio/wav')
    .send(Buffer.from('oops'))
    .expect(400);
  const path = tmpdir() + '/' + id + '.wav';
  await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=1', path]);
  const data = await readFile(path);
  await rm(path);
  await agent
    .put(endpoint)
    .set('x-nota', '1')
    .set('Content-Type', 'application/octet-stream')
    .send(data)
    .expect(200);
  await other.agent.get(endpoint).expect(404);
  await agent.get(endpoint).set('Range', 'bytes=0-19').expect(206).expect('Content-Length', '20');
  await agent.get(endpoint + '?download=1').expect('Content-Disposition', /attachment/);
  const args = [
    {
      rawText: '音频',
      source: 'upload',
      audio: { id, fileName: 'a.wav', mimeType: 'audio/wav', durationSec: 0, waveformPeaks: [] },
    },
  ];
  await expect(command(other.user, 'create', args, randomUUID())).rejects.toThrow();
  const item = await command(user, 'create', args, randomUUID());
  await command(user, 'stop', [item], randomUUID());
  await command(user, 'deleteNote', [item], randomUUID());
  await storage.cleanup();
  await agent.get(endpoint).expect(404);
});
import { vi } from 'vitest';
test('mock provider streams through real worker, duplicate events and one text retry', async () => {
  const { user, agent } = await login(),
    id = randomUUID();
  const path = tmpdir() + '/' + id + '.wav';
  await exec('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=2', path]);
  const bytes = await readFile(path);
  await rm(path);
  await agent
    .put('/api/audio/' + id)
    .set('x-nota', '1')
    .set('Content-Type', 'application/octet-stream')
    .send(bytes)
    .expect(200);
  const item = await command(
    user,
    'create',
    [
      {
        rawText: '语音',
        source: 'voice',
        audio: { id, fileName: 'test.wav', mimeType: 'audio/wav', durationSec: 2, waveformPeaks: [] },
      },
    ],
    randomUUID(),
  );
  vi.stubEnv('BAILIAN_API_KEY', 'test');
  vi.stubEnv('BAILIAN_BASE_URL', 'https://test.cn-beijing.maas.aliyuncs.com/compatible-mode/v1');
  vi.stubEnv('DEEPSEEK_API_KEY', 'test');
  let audio = 0,
    text = 0;
  const sse = (chunks: any[]) =>
    new Response(chunks.map((x) => 'data: ' + JSON.stringify(x) + '\n\n').join(''), {
      headers: { 'Content-Type': 'text/event-stream' },
    });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('cn-beijing')) {
      audio++;
      const payload = JSON.parse(String(init.body));
      expect(payload.input.messages[0].content[0].input_audio.data).toMatch(/^data:audio\/mpeg;base64,/);
      const frame = {
        request_id: 'test',
        output: { text: '把买书加入待办。' },
        usage: { input_tokens: 90, output_tokens: 10, total_tokens: 100 },
      };
      return sse([frame, frame]);
    }
    text++;
    if (text === 1) return new Response('busy', { status: 503 });
    const tools = [
      ['save_note_summary', { title: '购书', summary: '买书', tags: [], keyPoints: [] }],
      ['create_todo', { title: '买书' }],
    ].map(([name, p], index) => ({
      index,
      id: 'call_' + index,
      type: 'function',
      function: { name, arguments: JSON.stringify(p) },
    }));
    return sse([
      {
        id: 't' + text,
        choices: [
          {
            index: 0,
            delta: text === 2 ? { tool_calls: tools } : { content: '完成' },
            finish_reason: text === 2 ? 'tool_calls' : 'stop',
          },
        ],
      },
      {
        id: 't' + text,
        choices: [],
        usage: {
          prompt_tokens: 8,
          completion_tokens: 2,
          total_tokens: 10,
          prompt_cache_hit_tokens: 2,
          prompt_cache_miss_tokens: 6,
        },
      },
    ]);
  });
  try {
    await work();
    await db.query('update jobs set lease=now() where item=$1', [item]);
    await work();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
  const [job] = await db.query('select * from jobs where item=$1', [item]);
  expect(audio).toBe(1);
  expect(text).toBe(3);
  expect(job.state).toBe('completed');
  const { body: d } = await agent.get('/api/usage/' + job.id).expect(200);
  expect(d.calls).toBe(4);
  expect(d.unknown_calls).toBe(1);
  expect(d.tokens).toBe('120');
  expect(d.tools).toBe(2);
  expect(d.cost).toBeNull();
  expect((await agent.get('/api/quota')).body.used).toBe(1);
  expect((await agent.get('/api/todos')).body).toHaveLength(1);
  await command(user, 'deleteNote', [item], randomUUID());
  await storage.cleanup();
}, 15000);

test('calendar shifts and cancels only its linked alarm under the same owner', async () => {
  const u = await account(),
    other = await account();
  const id = await command(
    u,
    'createEvent',
    [{ title: '评审', startAt: '2031-05-04T15:00:00+08:00', remindAt: '2031-05-03T15:00:00+08:00' }],
    '',
  );
  const alarm = async () =>
    (await db.query("select d from items where u=$1 and k='reminders'", [u.id]))[0].d;
  await expect(command(other, 'updateEvent', [id, { status: 'cancelled' }], '')).rejects.toThrow();
  await command(u, 'updateEvent', [id, { startAt: '2031-05-04T16:00:00+08:00' }], '');
  expect((await alarm()).remindAt).toBe('2031-05-03T08:00:00.000Z');
  await command(u, 'updateEvent', [id, { status: 'cancelled' }], '');
  expect((await alarm()).status).toBe('cancelled');
});
test('simulated pro requires confirmation and preserves the Free bucket', async () => {
  const u = await account();
  await expect(command(u, 'simulatePlan', ['pro'], '')).rejects.toThrow();
  await command(u, 'create', note, randomUUID());
  await command(u, 'simulatePlan', ['pro', true], '');
  for (let i = 0; i < 11; i++) await command(u, 'create', note, randomUUID());
  expect(await db.query("select id from jobs where u=$1 and billing='committed'", [u.id])).toHaveLength(
    11,
  );
  await command(u, 'simulatePlan', ['free', true], '');
  await command(u, 'create', note, randomUUID());
  expect((await db.query('select used from buckets where u=$1', [u.id]))[0].used).toBe(2);
  await db.query("update jobs set state='blocked' where u=$1", [u.id]);
});
test('batch failure rolls back earlier changes', async () => {
  const u = await account();
  await command(u, 'createManualTodo', ['报价'], '');
  const read = async () =>
    (await db.query("select d from items where u=$1 and k='todos'", [u.id]))[0]?.d;
  const id = (await read()).id;
  await expect(command(u, 'batch', ['complete', [id, randomUUID()]], '')).rejects.toThrow();
  expect((await read()).status).toBe('pending');
  await command(u, 'batch', ['complete', [id]], '');
  expect((await read()).status).toBe('completed');
  await command(u, 'batch', ['deleteTodos', [id]], '');
  expect(await read()).toBeUndefined();
});
test('recurrence preserves month end and wall time over daylight savings', async () => {
  const { advance } = await import('../src/workspace/reminders');
  const monthly = {
    repeat: 'monthly',
    timezone: 'Asia/Shanghai',
    remindAt: '2027-01-31T10:00:00+08:00',
  };
  advance(monthly, Date.parse(monthly.remindAt));
  expect(monthly.remindAt).toBe('2027-02-28T02:00:00.000Z');
  advance(monthly, Date.parse(monthly.remindAt));
  expect(monthly.remindAt).toBe('2027-03-31T02:00:00.000Z');
  const daily = {
    repeat: 'daily',
    timezone: 'America/Los_Angeles',
    remindAt: '2027-03-13T10:00:00-08:00',
  };
  advance(daily, Date.parse(daily.remindAt));
  expect(daily.remindAt).toBe('2027-03-14T17:00:00.000Z');
});
