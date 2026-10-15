import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { SocketIoAdapter } from './common/socket-io.adapter';
import { AppModule } from './app.module';

const logger = new Logger('Bootstrap');
const isVercel = Boolean(process.env.VERCEL);

function assertRequiredEnv() {
  const required = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'TOTP_ENCRYPTION_KEY',
  ] as const;
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required env vars: ${missing.join(', ')}. Set them in the Vercel project (Settings → Environment Variables) for Production + Preview.`,
    );
  }
}

function corsOriginDelegate(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean | string) => void,
) {
  if (!origin) {
    callback(null, true);
    return;
  }

  const extra = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allow =
    origin === 'http://localhost:3000' ||
    origin === 'http://127.0.0.1:3000' ||
    origin === 'https://zynon.in' ||
    origin === 'https://www.zynon.in' ||
    origin.endsWith('.vercel.app') ||
    extra.includes(origin);

  callback(null, allow ? origin : false);
}

async function bootstrap() {
  assertRequiredEnv();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: false,
  });

  // Socket.IO is unreliable on Vercel Functions; skip the custom adapter there.
  // HTTP API (auth, feed, etc.) still works. Use a long-lived host for realtime later.
  if (!isVercel) {
    app.useWebSocketAdapter(new SocketIoAdapter(app));
  }

  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.enableCors({
    origin: corsOriginDelegate,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'X-Idempotency-Key',
      'If-None-Match',
    ],
    exposedHeaders: ['ETag'],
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

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  logger.log(`Listening on ${port}${isVercel ? ' (vercel)' : ''}`);
}

bootstrap().catch((err) => {
  console.error('Nest bootstrap failed:', err);
  process.exit(1);
});
