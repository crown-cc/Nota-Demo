import { createEvent, changeEvent, updateAlarm } from '../workspace/schedule';

import type { Job } from '../operations/lease';
import { get, put, hash } from '../database/store';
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
      ...(d.answer ? { summary: d.answer } : {}),
      suggestions: (p.suggestions || []).map((s) => ({ ...s, id: randomUUID(), status: 'pending' })),
    });
    c.summary = true;
    if (c.reorganize) c.done = true;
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
  if (name === 'create_event') {
    const action = hash(j.id + name + JSON.stringify(p));
    const [existing] = await m.query(
      "select id from items where u=$1 and k='calendar' and d->>'sourceActionId'=$2",
      [j.u, action],
    );
    if (!existing)
      await createEvent(m, j.u, j.tz, p, {
        sourceNoteId: d.id,
        sourceNoteTitle: d.title,
        sourceActionId: action,
      });
    result = p.title + ' · ' + p.startAt + (p.remindAt ? ' · 已关联提醒' : '');
    c.effect = true;
  }
  if (name === 'find_items') {
    result = await m.query(
      `select k,d->>'id' id,d->>'title' title,coalesce(d->>'startAt',d->>'dueAt',d->>'remindAt') time,d->>'eventId' event,d->>'repeat' repeat from items where u=$1 and k in ('todos','calendar','reminders') and d->>'status' in ('scheduled','upcoming','pending') and position(lower($2) in lower(d->>'title'))>0 order by created desc limit 40`,
      [j.u, p.keyword],
    );
  }
  if (name === 'change_item') {
    const found = c.results
      .filter((x) => x.name === 'find_items')
      .reverse()
      .flatMap((x) => x.result)
      .find((x) => x.id === p.id);
    if (!found) throw Error('missing lookup');
    if (found.event && c.results.some((x) => x.name === 'change_item' && x.input.id === found.event)) {
      c.results.push({ id, name, input: p, result: '关联提醒已随日程同步，无需重复执行' });
      return { again: true };
    }
    const row = await get(m, j.u, found.k, p.id);
    if (
      row.title !== found.title ||
      (row.startAt || row.dueAt || row.remindAt || null) !== found.time ||
      !['scheduled', 'pending', 'upcoming'].includes(row.status)
    )
      throw Error('stale item');
    const cancel = p.action === 'cancel';
    if (p.action === 'complete' && found.k !== 'todos') throw Error('invalid action');
    const title = p.title ? { title: p.title } : {};
    if (found.k === 'calendar')
      await changeEvent(
        m,
        j.u,
        row.id,
        cancel ? { status: 'cancelled' } : { ...title, startAt: p.time },
      );
    else if (found.k === 'reminders')
      await updateAlarm(
        m,
        j.u,
        row,
        cancel ? { status: 'cancelled' } : { ...title, remindAt: p.time, repeat: p.repeat },
      );
    else if (cancel) {
      await m.query("delete from items where u=$1 and k='todos' and id=$2", [j.u, row.id]);
      await m.query("insert into events(u,k,item,body) values($1,'todos',$2,'{}')", [j.u, row.id]);
    } else
      await put(m, j.u, 'todos', {
        ...row,
        ...title,
        dueAt: p.time || row.dueAt,
        ...(p.action === 'complete' ? { status: 'completed', completedAt: timestamp } : {}),
      });
    result =
      (cancel ? '已取消' : p.action === 'complete' ? '已完成' : '已修改') +
      (p.title || row.title) +
      (p.time ? ' · ' + p.time : '');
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
    c.effect = true;
    c.done = true;
    if (!query) {
      d.summary = d.answer;
      c.summary = true;
      d.title = d.rawText.slice(0, 50);
    }
  }
  c.results.push({ id, name, input: p, result });
  if (!query)
    d.agentTrace.push({
      id,
      seq: d.agentTrace.length + 1,
      stage: 'tool_call',
      toolName: name,
      label: {
        create_event: '创建日程',
        find_items: '查询事项',
        change_item: '变更事项',
        answer: '回答问题',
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
