import type { Job } from '../operations/lease';
import { put, hash } from '../database/store';
import { finish } from '../operations/quota';
import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
export async function executeTool(m: EntityManager, j: Job, d: any, call: any) {
  const c = j.ctx,
    query = j.k === 'queryHistory',
    timestamp = new Date().toISOString();
  const { input: p, name, id } = call;
  const start = Date.now();
  let result: any = '已保存';
  let waiting = false;
  if (name === 'save_note_summary') {
    Object.assign(d, p, {
      suggestions: (p.suggestions || []).map((s) => ({ ...s, id: randomUUID(), status: 'pending' })),
    });
    c.summary = true;
    c.effect = true;
  }
  if (name === 'create_todo' || name === 'create_reminder') {
    const todo = name === 'create_todo';
    const action = hash(j.id + name + JSON.stringify(p));
    const exists = await m.query("select id from items where u=$1 and d->>'sourceActionId'=$2", [
      j.u,
      action,
    ]);
    if (!exists.length)
      await put(m, j.u, todo ? 'todos' : 'reminders', {
        ...p,
        userId: j.u,
        id: randomUUID(),
        status: todo ? 'pending' : 'upcoming',
        timezone: j.tz,
        sourceNoteId: d.id,
        sourceNoteTitle: d.title,
        sourceActionId: action,
        aiGenerated: true,
        createdAt: timestamp,
      });
    else result = '已存在';
    c.effect = true;
  }
  if (name === 'ask_user') {
    d.clarification = { ...p, id };
    waiting = true;
    result = '等待补充';
    d.status = 'waiting_input';
  }
  if (name === 'search_notes') {
    result = await m.query(
      `select id,d->>'title' title,left(coalesce(d->>'editedTranscript',nullif(d->>'transcript',''),d->>'rawText'),1200) original,d->>'source' source,created from items where u=$1 and k='notes' and id<>$2 and (cardinality($3::text[])=0 or (d->>'title'||' '||(d->>'rawText')||' '||(d->>'transcript')||coalesce(d->>'editedTranscript','')) ilike any($3)) and created>=coalesce($4::timestamptz,'-infinity') and created<coalesce($5::timestamptz,'infinity') order by created desc limit 8`,
      [j.u, d.id, p.keywords.map((x) => '%' + x + '%'), p.from, p.to],
    );
    if (query) d.searchSteps.push('检索 ' + p.keywords.join('、') + ' · ' + result.length + ' 条');
  }
  if (name === 'answer') {
    const rows = c.results.filter((x) => x.name === 'search_notes').flatMap((x) => x.result);
    if (!c.results.some((x) => x.name === 'search_notes')) throw Error('missing search');
    d.citations = p.quotes.flatMap((q) => {
      const row = rows.find((x) => x.id === q.id && x.original.includes(q.excerpt));
      return row
        ? [
            {
              noteId: row.id,
              noteTitle: row.title,
              source: row.source,
              recordedAt: row.created,
              excerpt: q.excerpt,
            },
          ]
        : [];
    });
    d.answer = d.citations.length ? p.answer : '未找到可靠的原文依据。';
    c.effect = c.done = true;
  }
  c.results.push({ id, name, input: p, result });
  if (!query)
    d.agentTrace.push({
      id,
      seq: d.agentTrace.length + 1,
      stage: 'tool_call',
      toolName: name,
      label: {
        save_note_summary: '保存摘要',
        create_todo: '创建待办',
        create_reminder: '设置提醒',
        search_notes: '搜索便签',
        ask_user: '请求补充',
      }[name],
      paramsSummary: JSON.stringify(p),
      resultSummary: Array.isArray(result) ? '命中 ' + result.length + ' 条' : result,
      status: waiting ? 'waiting' : 'completed',
      durationMs: Date.now() - start,
      timestamp,
    });
  if (waiting) {
    await finish(m, j, 'waiting');
    return;
  }
  return { again: true };
}
