# Zynon

Zynon is a social app monorepo: a Next.js web app, an Expo / React Native mobile app, and a NestJS API on PostgreSQL (Prisma). People can register and sign in, follow others, post and interact with media, use stories, and message in real time.

A live inventory of what is implemented — and what is not — is in [docs/IMPLEMENTED.md](docs/IMPLEMENTED.md). Use that document rather than assuming Instagram-level parity.

## What's in the repo

| Path | Package | Role |
| --- | --- | --- |
| `apps/web` | `@zynon/web` | Next.js web app (`http://localhost:3000`) |
| `apps/backend` | `@zynon/backend` | NestJS API (`http://localhost:3001/api`) |
| `apps/mobile` | `@zynon/mobile` | Expo app (core surfaces; not full web parity) |
| `packages/*` | shared TS configs | Tooling |

Implemented areas include account auth (sessions, password reset, TOTP 2FA), profiles and the follow graph, posts and a chronological feed, stories, and messaging (Socket.IO, with an Ably fallback). Media can go to Cloudinary, S3/R2, or local `uploads/` depending on env. See [docs/IMPLEMENTED.md](docs/IMPLEMENTED.md) for the exact list and known gaps.

## Tech stack

- pnpm and Turborepo
- Next.js, Expo / React Native, NestJS
- PostgreSQL and Prisma
- Redis (Compose service)
- Socket.IO

Node 22+ is required for the backend (`engines` in `apps/backend/package.json`). The repo pins `packageManager` to pnpm 12.9.1.

## Run locally

Start Postgres and Redis:

```bash
docker compose up -d
```

Compose publishes Postgres on host port **5433** (to avoid clashing with a local 5432) and Redis on **6379**. The database user, password, and name are `zynon`.

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
```

Point the backend env at the Compose Postgres instance, then:

```bash
pnpm --filter @zynon/backend prisma:migrate
pnpm dev:web          # http://localhost:3000
pnpm dev:backend      # http://localhost:3001/api
pnpm dev:mobile       # Expo
```

`pnpm dev` runs the Turborepo dev task across web, backend, and mobile. Health check: `GET /api/health`.

A `vercel.json` at the repo root describes a web + backend deployment layout. There is no public production URL recorded in the repository.

## Docs

- [docs/IMPLEMENTED.md](docs/IMPLEMENTED.md) — feature inventory
- [docs/design-system.md](docs/design-system.md) — design system
- [docs/perf-roadmap.md](docs/perf-roadmap.md) — performance notes
