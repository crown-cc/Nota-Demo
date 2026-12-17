import { UsageController } from './usage/controller';
import { storage } from './media/storage';
import 'reflect-metadata';
import { Module, Controller, Get, Catch, ArgumentsHost } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ZodError } from 'zod';
import { db, init } from './database/store';
import { AuthController } from './auth/session';
import { WorkspaceController } from './workspace/controller';
import { AudioController } from './media/controller';
import { worker } from './operations/worker';
@Controller()
class HealthController {
  @Get('health') async health() {
    await db.query('select 1');
    return { ok: true };
  }
}
@Catch(ZodError, RangeError)
class InvalidInput {
  catch(error: Error, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(400).json({ message: '参数格式有误' });
  }
}
@Module({
  controllers: [HealthController, AuthController, AudioController, UsageController, WorkspaceController],
})
class AppModule {}
export async function server() {
  await init();
  await storage.indexExisting();
  const app = await NestFactory.create(AppModule, { logger: ['error'], bodyParser: false });
  app.setGlobalPrefix('api');
  app.use(require('express').json({ limit: '16mb' }));
  app.useGlobalFilters(new InvalidInput());
  await app.init();
  return app;
}
if (require.main === module)
  server().then(async (app) => {
    await app.listen(4000);
    worker();
  });
