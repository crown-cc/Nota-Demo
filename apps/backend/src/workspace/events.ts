import { db } from '../database/store';
export async function events(q, r) {
  let cursor = q.headers['last-event-id'] || '0',
    closed = false;
  if (!/^\d+$/.test(cursor)) return r.sendStatus(400);
  r.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  r.flushHeaders();
  r.on('close', () => (closed = true));
  let ticks = 0;
  while (!closed) {
    if (++ticks % 20 === 0) {
      const session = await db.query('select u from sessions where token=$1 and expires>now()', [
        q.token,
      ]);
      if (!session.length) return r.end();
      r.write(': keepalive\n\n');
    }
    const rows = await db.query(
      'select seq,k,item,body from events where u=$1 and seq>$2 order by seq limit 100',
      [q.user.id, cursor],
    );
    for (const row of rows) {
      cursor = row.seq;
      r.write('id: ' + cursor + '\ndata: ' + JSON.stringify(row) + '\n\n');
    }
    if (rows.length < 100) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
}
