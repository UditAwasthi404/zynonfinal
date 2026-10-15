# Zynon — Implementation Status

Snapshot of what is built in the monorepo as of the profile + settings work.  
Stack: **pnpm + Turborepo**, NestJS backend, Next.js web, Expo mobile (scaffold only), PostgreSQL (Neon) via Prisma.

---

## 1. Monorepo layout

| Path | Package | Status |
|------|---------|--------|
| `apps/backend` | `@zynon/backend` | Live API (NestJS) |
| `apps/web` | `@zynon/web` | Live web app (Next.js) |
| `apps/mobile` | `@zynon/mobile` | Expo scaffold only |
| `packages/*` | Shared TS configs, etc. | Tooling |

### Dev commands (from repo root)

```bash
pnpm dev              # all apps with a `dev` script (web + backend + mobile)
pnpm dev:web          # Next.js → http://localhost:3000
pnpm dev:backend      # NestJS → http://localhost:3001 (prefix `/api`)
pnpm dev:mobile       # Expo
```

Backend env: `apps/backend/.env` (`DATABASE_URL`, JWT secrets, etc.).  
Web env: `NEXT_PUBLIC_API_URL` (default `http://localhost:3001/api`).

### Database migrations applied

1. `20261011061500_init_postgres` — base auth schema  
2. `20261011140000_auth_schema_reconcile` — account disable/delete + 2FA fields  
3. `20261011150000_profile_follow_posts` — Follow + Post  
4. `20261011160000_profile_settings_privacy` — private accounts, settings, blocks, etc.

```bash
cd apps/backend
npx prisma migrate deploy
npx prisma generate   # stop `pnpm dev` first on Windows if you hit EPERM on the query engine DLL
```

---

## 2. Auth & sessions (backend + web)

### Features

- Register / login (email or username + password)
- JWT access + refresh tokens, refresh-token rotation
- Device tracking on login/refresh
- Session list, revoke one session, logout, logout-others
- Password change (invalidates other sessions as designed)
- Failed-login lockout
- Auth event audit log (`AuthEvent` / `AuthEventType`)
- **TOTP 2FA**: setup (QR), enable, disable, backup codes, login challenge (`2fa/verify-login`)
- **Account disable** (temporary) — login reactivates
- **Account delete** — 30-day grace (`deletionScheduledAt`); login cancels; cron finalizes soft-delete + identity scrub
- Global validation pipe, CORS, throttling (Nest module)

### Web routes

| Route | Purpose |
|-------|---------|
| `/login` | Sign in (+ 2FA challenge when required) |
| `/signup` | Register |
| `/` | Redirects to `/{username}` or `/login` |

### Auth API (`/api/auth/...`)

| Method | Path | Notes |
|--------|------|--------|
| POST | `/auth/register` | Create user + empty `UserSettings` |
| POST | `/auth/login` | May return `requires2fa` |
| POST | `/auth/2fa/verify-login` | Complete 2FA login |
| POST | `/auth/refresh` | Rotate tokens |
| POST | `/auth/logout` | |
| POST | `/auth/logout-others` | |
| GET | `/auth/me` | Current user |
| GET | `/auth/sessions` | Devices / sessions |
| DELETE | `/auth/sessions/:sessionId` | |
| PATCH | `/auth/password` | |
| POST | `/auth/account/disable` | |
| POST | `/auth/account/delete` | Password + username confirm (+ 2FA code if enabled) |
| GET/POST | `/auth/2fa/*` | status, setup, enable, disable, backup-codes |

---

## 3. Accounts Center (web)

Meta-style **Accounts Center** for identity/security (separate from Instagram-style Settings).

| Route | Features |
|-------|----------|
| `/accounts` | Hub |
| `/accounts/personal-details` | Username, full name, bio, avatar URL |
| `/accounts/password-and-security` | Password change + 2FA panel |
| `/accounts/sessions` | Where you’re logged in; revoke |
| `/accounts/account` | Ownership / status entry |
| `/accounts/account/deactivation-or-deletion` | Disable or schedule delete (Instagram-like, not one-click) |

Nav also links to **Settings and activity** (`/settings`).

### Users API

| Method | Path | Notes |
|--------|------|--------|
| GET | `/users/me` | Profile fields |
| PATCH | `/users/me` | Update username / name / bio / avatar |

---

## 4. Profile & social graph

### Features (live)

- Public profile page at `/{username}`
- Avatar, name, bio, posts / followers / following counts
- Edit profile modal (own profile)
- New post modal (image URL + caption)
- Posts grid; delete own post
- Follow / unfollow
- **Private accounts**: follow creates a **request**; button shows **Requested**; cancel via unfollow
- Lock icon when `isPrivate`
- Private-profile empty state: “This account is private”
- Followers / following list modals (hidden when private and viewer isn’t allowed)
- Blocked users cannot view each other’s profiles
- Header links: Profile, Settings, Accounts

### Profiles API (`/api/profiles/...`)

| Method | Path | Notes |
|--------|------|--------|
| GET | `/profiles/:username` | Includes `isPrivate`, `canViewContent`, `hasPendingRequest`, etc. |
| POST | `/profiles/:username/follow` | `{ following, requested }` |
| DELETE | `/profiles/:username/follow` | Also cancels pending request |
| GET | `/profiles/:username/followers` | Enforces privacy |
| GET | `/profiles/:username/following` | Enforces privacy |

---

## 5. Posts (3 phases shipped)

### Phase 1 — Home feed
- `GET /posts/feed` — own posts + following, cursor pagination
- Excludes muted (`mutePosts`) and blocked accounts
- Each item includes author card (`id`, `username`, `fullName`, `avatarUrl`)
- Web: `/` is the Home feed (logged-in); shared `AppHeader` (Home / Profile / Settings / Accounts)

### Phase 2 — Likes + comments
- Models: `Like`, `Comment`
- Like / unlike; list / create / delete comments
- Comment rules honor `allowCommentsFrom` + `limitInteractions`
- `hideLikeAndViewCounts` hides counts from non-owners
- Feed cards + profile post modal support like/comment UI

### Phase 3 — Media upload
- `POST /posts/upload` — multipart image (JPEG/PNG/WebP/GIF, ≤8MB)
- Files stored under `apps/backend/uploads/` (gitignored), served at `/uploads/...`
- New post modal: **Upload** (default) or **Image URL** fallback
- Optional env: `PUBLIC_API_URL` for absolute upload URLs in production

### Posts API

| Method | Path |
|--------|------|
| GET | `/posts/feed?cursor=&limit=` |
| POST | `/posts/upload` |
| GET | `/posts/:postId` |
| POST | `/posts` |
| DELETE | `/posts/:postId` |
| POST / DELETE | `/posts/:postId/like` |
| GET / POST | `/posts/:postId/comments` |
| DELETE | `/posts/:postId/comments/:commentId` |
| GET | `/profiles/:username/posts` |

### Messaging (DMs)

- 1:1 conversations (`Conversation` + `Message`)
- Follow connection → open thread; strangers → **message request** (honors `allowMessageRequestsFrom`)
- Inbox (`/messages`), requests tab, thread view with accept/decline
- Unread indicators via last-read timestamps
- Profile **Message** button; header **Messages** link
- Blocks prevent messaging

| Method | Path |
|--------|------|
| GET | `/messages/inbox` |
| GET | `/messages/requests` |
| POST | `/messages` `{ username, text }` |
| GET | `/messages/:conversationId` |
| POST | `/messages/:conversationId` `{ text }` |
| POST | `/messages/:conversationId/accept` \| `decline` |

### Realtime messaging
- Socket.IO namespace `/ws` (JWT via `auth.token`)
- Events: `message:new`, `inbox:updated`
- Web chat + inbox refresh live when connected

### Save / Archive / Explore
- Save bookmark on posts → `/settings/saved`
- Archive own posts (hidden from profile/feed) → `/settings/archive` + unarchive
- Explore: `/explore` — recent posts from **public** accounts (excludes muted/blocked)

| Method | Path |
|--------|------|
| GET | `/posts/explore` |
| GET | `/posts/saved` |
| GET | `/posts/archived` |
| POST / DELETE | `/posts/:id/save` |
| POST / DELETE | `/posts/:id/archive` |

**Still not built:** group chats, stories, reels, CDN/S3, typed indicators, push notifications.

---

## 6. Settings and activity (Instagram-style)

Entry: `/settings` (also from profile **Settings** button).  
Shell: left nav + content; requires auth.

### Live controls (persisted via API)

| Area | Route | What works |
|------|-------|------------|
| Account privacy | `/settings/account-privacy` | Public ↔ private (confirm dialogs). Going public auto-accepts pending follow requests |
| Comments | `/settings/comments` | Who can comment (`AudienceOption`) |
| Tags & mentions | `/settings/tags-and-mentions` | Audience for tags/mentions |
| Messages & story replies | `/settings/messages-and-story-replies` | Message requests + story replies audience |
| Sharing & remixes | `/settings/sharing-and-remixes` | Allow sharing / remixes toggles |
| Story | `/settings/story` | Story replies audience + activity status |
| Limit interactions | `/settings/limit-interactions` | Master limit toggle |
| Like & share counts | `/settings/like-and-share-counts` | Hide like/view counts |
| Follow & invite | `/settings/follow-and-invite` | Similar account suggestions + activity status |
| Notifications | `/settings/notifications` | Category toggles stored as JSON |
| Follow requests | `/settings/follow-requests` | Accept / decline |
| Blocked | `/settings/blocked` | Add/remove by username (also removes follows/requests/close friends) |
| Restricted | `/settings/restricted` | List manage |
| Muted accounts | `/settings/muted-accounts` | List manage |
| Close Friends | `/settings/close-friends` | List manage |

Audience enum: `EVERYONE` | `FOLLOWERS` | `FOLLOWING` | `OFF`.

### Settings API (`/api/settings/...`, JWT required)

| Method | Path |
|--------|------|
| GET/PATCH | `/settings` |
| GET | `/settings/follow-requests` |
| POST | `/settings/follow-requests/:id/accept` \| `.../decline` |
| GET/POST/DELETE | `/settings/blocked` … |
| GET/POST/DELETE | `/settings/restricted` … |
| GET/POST/DELETE | `/settings/muted` … |
| GET/POST/DELETE | `/settings/close-friends` … |

### Placeholder pages (UI shell only — “coming soon”)

Saved, Archive, Your activity, Time management, Favorites, Content preferences, Hidden Words, Device permissions, Archiving & downloading, Accessibility, Language, Data usage, Website permissions, Help, Privacy Center, Account Status, About.

These are linked in the hub for Instagram IA parity; most need product features (feed, DMs, stories) before they can be fully real.

### Privacy enforcement today

| Behavior | Enforced? |
|----------|-----------|
| Private posts hidden unless follower / self | Yes (profiles + posts) |
| Follow request flow | Yes |
| Block hides profile | Yes |
| Going public accepts pending requests | Yes |
| Audience options (comments/tags/DMs) | Stored; **not** fully enforced on missing features (no comments/DMs yet) |
| Mute / restrict / close friends | Stored + list UI; limited runtime effect until feed/stories/DMs exist |
| Notification prefs | Stored; no push/email delivery yet |

---

## 7. Data model (high level)

**User** — identity, password, 2FA, status (`ACTIVE` / `DISABLED` / `SUSPENDED` / `DELETED`), `isPrivate`, profile fields.

**Auth** — `Device`, `Session`, `AuthEvent`, `TwoFactorBackupCode`.

**Social** — `Follow`, `FollowRequest`, `Post`, `Block`, `RestrictedUser`, `MutedUser`, `CloseFriend`.

**Settings** — `UserSettings` (audiences, toggles, `notifications` JSON).

---

## 8. Web architecture notes

- Auth: client token storage + refresh in `apps/web/src/lib/api.ts` / `auth-provider`
- Types: `apps/web/src/lib/types.ts`
- Settings hook: `apps/web/src/hooks/use-settings.ts`
- UI direction: Instagram-like light chrome (`--ig-*` CSS variables in `globals.css`)

---

## 9. Mobile

Expo app is a **placeholder** (`App.tsx` hello screen). No auth/profile/settings wired yet.

---

## 10. Intentionally not implemented yet

- Explore / reels / stories / DMs (messaging is the next major track)
- Tags on posts, save/archive collections
- Cloud CDN / S3 (local disk upload only for now)
- Push/email notifications delivery
- Search users
- Reports / moderation tooling beyond `SUSPENDED` status in schema
- Full enforcement of every settings toggle
- Production hardening checklist (rate limits per-route audit, CDN, etc.) as a shipped product layer

---

## 11. Quick smoke checklist

1. `pnpm dev` from repo root (stop first if Prisma generate hits EPERM on Windows)  
2. Sign up → land on **Home** `/`  
3. **New post** → upload a photo (or URL) → see it in the feed  
4. Like + comment on a post; open profile grid → same interactions  
5. Follow another user → their posts appear in your feed  
6. `/settings` → Private account → follow request → accept  
7. `/accounts` → password, 2FA, sessions, disable/delete  
8. Block/mute/restrict/close friends by username  
9. `/messages` → send to a username; accept a request; realtime delivery with two browsers  
10. Save a post → `/settings/saved`; archive from profile → `/settings/archive`  
11. `/explore` shows public posts you don't follow  



---

## 12. Health

`GET /api/health` — backend liveness.
