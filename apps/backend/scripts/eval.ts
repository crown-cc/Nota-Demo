import { init, db } from '../src/database/store';
import { settings } from '../src/database/settings';
import { measured } from '../src/usage/record';
import { randomUUID } from 'node:crypto';
import { infer } from '../src/agent/model';
const cases = [
  ['窗外的桂花开了，空气很清新。', 'save_note_summary'],
  ['把整理合同加入待办，明天下午三点提醒我联系律师。', 'create_todo,create_reminder'],
  ['今天晚上九点提醒我取件，明天上午十点提醒我买票。', 'create_reminder,create_reminder'],
  ['提醒我给妈妈打电话，时间还没定，先问我。', 'ask_user'],
  ['上周我和谁开会？', 'search_notes'],
];
async function evaluate() {
  await init();
  const cfg = await settings();
  const [owner] = await db.query('insert into accounts(profile) values($1) returning id', [
    { role: 'evaluation' },
  ]);

  for (const [input, expected] of cases) {
    const [job] = await db.query(
      "insert into jobs(u,key,k,item,state,started) values($1,$2,'evaluation',gen_random_uuid(),'completed',now()) returning *",
      [owner.id, randomUUID()],
    );
    const { calls, ms, tokens } = await measured(
      job,
      {
        run: randomUUID(),
        provider: new URL(cfg.text_url).hostname === 'api.deepseek.com' ? 'deepseek' : 'compatible',
        model: cfg.text_model,
        kind: 'evaluation',
        step: 1,
      },
      (receipt) =>
        infer(
          { now: '2026-12-17T01:00:00Z', input, results: [] },
          expected === 'search_notes',
          'Asia/Shanghai',
          receipt,
          cfg,
        ),
    );
    await db.query('update jobs set ended=now() where id=$1', [job.id]);
    const names = calls.map((c) => c.name);
    const ok =
      (expected !== 'search_notes' ||
        calls.some(
          (c) =>
            Date.parse(c.input.from) === Date.parse('2026-12-07T00:00:00+08:00') &&
            Date.parse(c.input.to) === Date.parse('2026-12-14T00:00:00+08:00'),
        )) &&
      (expected !== 'create_todo,create_reminder' ||
        calls.some(
          (c) =>
            c.name === 'create_reminder' &&
            Date.parse(c.input.remindAt) === Date.parse('2026-12-18T15:00:00+08:00') &&
            c.input.title.includes('律师'),
        )) &&
      (expected !== 'ask_user' || !names.includes('create_reminder')) &&
      expected.split(',').every((n) => names.includes(n)) &&
      (expected !== 'save_note_summary' || names.every((n) => n === expected)) &&
      (!expected.endsWith('reminder,create_reminder') ||
        ['2026-12-17T13:00Z', '2026-12-18T02:00Z'].every((t) =>
          calls.some((c) => Date.parse(c.input.remindAt) === Date.parse(t)),
        ));
    console.log(JSON.stringify({ input, expected, ok, calls, ms, tokens }));
  }
}
evaluate().finally(() => db.isInitialized && db.destroy());
