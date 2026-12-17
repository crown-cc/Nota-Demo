import { pushKey, subscribe } from './push';
import { Controller, Post, Get, Req, Res, UseGuards, HttpCode } from '@nestjs/common';
import { db, day } from '../database/store';
import { SessionGuard } from '../auth/session';
import { events } from './events';
import { command } from './commands';
@Controller()
@UseGuards(SessionGuard)
export class WorkspaceController {
  @Post('logout') @HttpCode(200) async logout(@Req() q, @Res() r) {
    await db.query('delete from sessions where token=$1', [q.token]);
    r.clearCookie('nota').json(true);
  }
  @Get('events') stream(@Req() q, @Res() r) {
    return events(q, r);
  }
  @Get(':k') async read(@Req() q, @Res() r) {
    const k = q.params.k,
      u = q.user.id;
    if (k === 'pushEnabled')
      return r.json(!!(await db.query('select 1 from push_devices where token=$1', [q.token])).length);
    if (k === 'pushKey') return r.json(await pushKey());
    if (k === 'user') return r.json(q.user);
    if (k === 'quota') {
      const [row] = await db.query(
        `select ${day} as "bucketDay",coalesce((select used from buckets where u=$1 and day=${day}),0) total,(select count(*)::int from jobs where u=$1 and day=${day} and billing='reserved') reserved`,
        [u],
      );
      return r.json({
        ...row,
        used: row.total - row.reserved,
        limit: 10,
        isUnlimited: q.user.plan === 'pro',
        userId: u,
      });
    }
    r.json(
      (await db.query('select d from items where u=$1 and k=$2 order by created desc', [u, k])).map(
        (x) => x.d,
      ),
    );
  }
  @Post(':action') @HttpCode(200) async mutate(@Req() q, @Res() r) {
    if (q.params.action === 'subscribe') return r.json(await subscribe(q.token, q.body[0]));
    r.json(await command(q.user, q.params.action, q.body, q.headers['idempotency-key']));
  }
}
