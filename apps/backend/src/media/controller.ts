import { Controller, Put, Get, Req, Res, UseGuards, Param, ParseUUIDPipe } from '@nestjs/common';
import { SessionGuard } from '../auth/session';
import { storage } from './storage';
@Controller('audio')
@UseGuards(SessionGuard)
export class AudioController {
  @Put(':id') save(@Req() q, @Param('id', ParseUUIDPipe) id: string) {
    return storage.save(q.user.id, id, q);
  }
  @Get(':id') async read(@Req() q, @Res() r, @Param('id', ParseUUIDPipe) id: string) {
    const row = await storage.read(q.user.id, id);
    r.set({
      'Content-Type': row.mime,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (q.query.download === '1')
      r.attachment(id + '.' + (row.mime === 'audio/mpeg' ? 'mp3' : row.mime.split('/')[1]));
    r.sendFile(row.path);
  }
}
