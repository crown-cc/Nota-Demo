import {
  Controller,
  HttpCode,
  Post,
  Req,
  Res,
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { db, hash } from '../database/store';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
@Injectable()
export class SessionGuard {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    if (req.method !== 'GET' && !req.headers['x-nota']) throw new ForbiddenException();
    const token = hash(req.headers.cookie?.match(/(?:^|; )nota=([a-f0-9]+)/)?.[1] || '');
    const [user] = await db.query(
      'select id,profile from accounts join sessions on u=id where token=$1 and expires>now()',
      [token],
    );

    if (!user) throw new UnauthorizedException();
    req.user = { ...user.profile, id: user.id };
    req.token = token;
    return true;
  }
}
@Controller()
export class AuthController {
  @Post('login') @HttpCode(200) async login(@Req() req, @Res() r) {
    if (!req.headers['x-nota']) throw new ForbiddenException();
    const email = z.string().email().parse(req.body.email).toLowerCase();
    let [user] = await db.query('select * from accounts where email=$1', [email]);
    const salt = user?.password.split('.')[0] || randomUUID();
    const digest =
      salt +
      '.' +
      (
        (await promisify(scrypt)(z.string().min(8).parse(req.body.password), salt, 64)) as Buffer
      ).toString('hex');
    if (req.body.register) {
      if (user) return r.status(409).send('邮箱已注册');
      [user] = await db.query(
        'insert into accounts(email,password,profile) values($1,$2,$3) returning *',
        [
          email,
          digest,
          {
            email,
            name: email.split('@')[0],
            timezone: 'Asia/Shanghai',
            plan: 'free',
            role: '个人',
            avatarInitials: email[0].toUpperCase(),
          },
        ],
      );
    }
    if (!user || !timingSafeEqual(Buffer.from(user.password), Buffer.from(digest)))
      return r.sendStatus(401);
    const secret = randomBytes(32).toString('hex');
    await db.query('insert into sessions(token,u) values($1,$2)', [hash(secret), user.id]);
    return r
      .cookie('nota', secret, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 2592000000,
      })
      .json(true);
  }
}
