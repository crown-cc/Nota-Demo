import { notify } from './push';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
export function advance(d: any, now = Date.now()) {
  const first = DateTime.fromISO(d.anchor || d.remindAt, { zone: d.timezone || 'Asia/Shanghai' });
  const unit = d.repeat === 'monthly' ? 'months' : d.repeat === 'weekly' ? 'weeks' : 'days';
  let n = Math.max(
    1,
    Math.floor(DateTime.fromMillis(now, { zone: first.zoneName }).diff(first, unit).as(unit)),
  );
  while (first.plus({ [unit]: n }).toMillis() <= now) n++;
  d.anchor ??= d.remindAt;
  d.remindAt = first
    .plus({ [unit]: n })
    .toUTC()
    .toISO();
}
import { db, get, put, lock } from '../database/store';
export async function due() {
  const rows = await db.query(
    "select u,id from items where k='reminders' and d->>'status'='upcoming' and (d->>'remindAt')::timestamptz<=now() limit 50",
  );
  for (const { u, id } of rows)
    await db
      .transaction(async (m) => {
        await lock(m, u);
        const d = await get(m, u, 'reminders', id);
        if (d.status !== 'upcoming' || Date.parse(d.remindAt) > Date.now()) return;
        const repeats = d.repeat && d.repeat !== 'none';
        if (repeats) advance(d);
        else d.status = 'triggered';
        const notificationId = repeats ? randomUUID() : id;
        await put(m, u, 'reminders', d);
        await put(m, u, 'notifications', {
          id: notificationId,
          userId: u,
          reminderId: id,
          noteId: d.sourceNoteId,
          title: d.title,
          body: '提醒时间到了',
          createdAt: new Date().toISOString(),
        });
        return { notificationId, title: d.title };
      })
      .then((row) => {
        if (row)
          void notify(u, row.notificationId, row.title).catch(() => console.warn('Push unavailable'));
      });
}
