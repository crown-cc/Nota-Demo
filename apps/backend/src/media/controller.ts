import { Controller, Put, Get, Req, Res, UseGuards, Param, ParseUUIDPipe } from '@nestjs/common';
import { SessionGuard } from '../auth/session';
import { file, upload } from './audio';
@Controller('audio')
@UseGuards(SessionGuard)
export class AudioController {
  @Put(':id') async save(@Req() q, @Param('id', ParseUUIDPipe) id: string) {
    await upload(q.user.id + '/' + id, q);
    return { ok: true };
  }
  @Get(':id') read(@Req() q, @Res() r, @Param('id', ParseUUIDPipe) id: string) {
    r.set('Content-Type', 'application/octet-stream')
      .set('X-Content-Type-Options', 'nosniff')
      .sendFile(file(q.user.id + '/' + id));
  }
}
