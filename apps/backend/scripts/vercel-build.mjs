/**
 * Vercel monorepo fix: Nest's default function tracing misses pnpm-hoisted
 * @nestjs/* packages. Bundle the compiled app into one CJS file so the
 * serverless function is self-contained (Prisma stays external for engines).
 */
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = join(root, 'api', 'server.cjs');

process.chdir(root);

console.log('→ prisma generate');
execSync('pnpm exec prisma generate', { stdio: 'inherit' });

if (process.env.VERCEL_ENV === 'production') {
  console.log('→ prisma migrate deploy');
  // Migrations need a direct (non-pooled) Neon connection: advisory locks
  // time out through PgBouncer (P1002). Use DIRECT_URL if set, else strip -pooler.
  const directUrl =
    process.env.DIRECT_URL ||
    (process.env.DATABASE_URL || '').replace('-pooler.', '.');
  execSync('pnpm exec prisma migrate deploy', {
    stdio: 'inherit',
    // Only one production build migrates at a time; skip Prisma's advisory
    // lock so a lock left behind by a stale pooled session can't block deploys.
    env: {
      ...process.env,
      DATABASE_URL: directUrl,
      PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: '1',
    },
  });
}

console.log('→ nest build');
execSync('pnpm exec nest build', { stdio: 'inherit' });

mkdirSync(join(root, 'api'), { recursive: true });

console.log('→ esbuild bundle → api/server.cjs');
await build({
  entryPoints: [join(root, 'dist', 'main.js')],
  outfile,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  keepNames: true,
  legalComments: 'none',
  // Prisma engines load from node_modules; optional Nest packages are try/catch'd
  external: [
    '@prisma/client',
    '.prisma/client',
    '@prisma/engines',
    '@prisma/engines/*',
    'prisma',
    'fsevents',
    '@nestjs/microservices',
    '@nestjs/microservices/*',
    '@nestjs/microservices/microservices-module.js',
    // Optional AWS CRT bindings (not required for PutObject on Node)
    '@aws-sdk/signature-v4-crt',
    '@aws-sdk/client-s3-crt',
  ],
  banner: {
    js: 'require("reflect-metadata");',
  },
});

writeFileSync(
  join(root, 'api', 'package.json'),
  `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`,
);

console.log('✓ vercel backend bundle ready:', outfile);
