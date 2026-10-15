import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { SocketIoAdapter } from './common/socket-io.adapter.js';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: false,
  });

  // Required for Nest + Socket.IO realtime messaging (CORS + transports)
  app.useWebSocketAdapter(new SocketIoAdapter(app));

  // Needed for correct client IPs behind proxies / reverse proxies
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  await app.listen(process.env.PORT ?? 3001);
}

await bootstrap();
