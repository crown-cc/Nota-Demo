import { db, get, put, lock } from '../database/store';
export async function due() {
  const rows = await db.query(
    "select u,id from items where k='reminders' and d->>'status'='upcoming' and (d->>'remindAt')::timestamptz<=now() limit 50",
  );
  for (const { u, id } of rows)
    await db.transaction(async (m) => {
      await lock(m, u);
      const d = await get(m, u, 'reminders', id);
      if (d.status !== 'upcoming' || Date.parse(d.remindAt) > Date.now()) return;
      d.status = 'triggered';
      await put(m, u, 'reminders', d);
      await put(m, u, 'notifications', {
        id,
        userId: u,
        reminderId: id,
        noteId: d.sourceNoteId,
        title: d.title,
        body: '提醒时间到了',
        createdAt: new Date().toISOString(),
      });
    });
}
