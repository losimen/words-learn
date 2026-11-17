# Words: running it for real

A typing flashcard trainer for learning German vocabulary from Ukrainian. It is one product with two faces — a
**Telegram bot** and a **web app** (a Telegram Mini App that also runs in any browser) — on one account and one
database: whatever you can do in one of them you can do in the other, and both show the same cards, progress and numbers.

- Add cards by sending `der Hund --- собака` (one line or a whole list) in the chat, or in the «Додати» sheet of the web app.
- Train by **typing** the translation; answers are checked forgivingly (case, punctuation, `ae/oe/ue/ss`, small typos,
  notes in brackets) and strictly where it matters (articles, word order, words you mix up).
- A Leitner-style schedule per card and direction decides what is asked next; when nothing is due, training continues
  as free practice.
- List, search, edit and delete cards; undo an add within 15 minutes; choose the training direction; statistics with a
  7-day chart and a streak; sign out of the web app on all devices.

One Node process serves the HTTP API, the bot and the built web app; the data is a single SQLite file.

**Two languages, one process.** German is the main tenant; an English tenant (its own bot `BOT_TOKEN_EN` and database,
words only, no grammar modules) lives inside the same two paths at `/web/en/` and `/api/en/` — the HTTP server hands
those requests to the English app with the `/en` cut off (`mountTarget` in `apps/server/src/http/app.ts`).

**One domain, two paths.** The product never uses the root of its domain. Each half is registered under its own path:

| Path | What | Served by |
|---|---|---|
| `https://<domain>/web/` | frontend: the web app (Telegram Mini App and browser), its pages, scripts and fonts | static files of `apps/web/dist` |
| `https://<domain>/api` | backend: the HTTP API, `GET /api/health` and the Telegram webhook `POST /api/tg/webhook` | the Node server |

`https://<domain>/` and `/web` (without the slash) redirect to `/web/`; every other path answers 404. The two values
live in one place each: `base` in `apps/web/vite.config.ts` and `WEB_BASE_PATH` / `WEBHOOK_PATH` in
`apps/server/src/config.ts` (a test keeps the first two equal).

**Contents:** [Create the bots](#1-create-the-bots) · [Local development](#2-local-development) ·
[Trying the Mini App locally](#3-trying-the-mini-app-locally) · [Tests and checks](#4-tests-and-checks) ·
[Production on a VPS](#5-production-on-a-vps) · [First-deploy checklist](#6-first-deploy-checklist-for-the-owner) ·
[Running the image without a domain](#7-running-the-image-without-a-domain) ·
[Configuration reference](#8-configuration-reference) · [Backup and restore](#9-backup-and-restore) ·
[Troubleshooting](#10-troubleshooting) · [Project structure](#11-project-structure)

## 1. Create the bots

In Telegram, open [@BotFather](https://t.me/BotFather):

1. Send `/newbot`, choose a display name and a username (it must end in `bot`).
2. Copy the token it prints (`123456789:AA…`). This is `BOT_TOKEN`.
3. Do this **twice**: one bot for production and one for development — two bots, two tokens. A local run with the
   production token takes the production bot offline (see [Local development](#2-local-development)).

That is all. The commands, the menu button, the descriptions and the webhook are configured by the application every
time it starts. Optional: `/setuserpic` for a picture.

Keep the tokens secret: whoever has a bot's token can read its messages and sign in to the web app as any of its users.

## 2. Local development

Prerequisites: Node ≥ 24.15 and pnpm 11 (`corepack enable` provides the pinned version).

```sh
cp .env.example .env
pnpm install
pnpm dev
```

`pnpm dev` runs the server on `http://127.0.0.1:3000` (restarting on every change, reading `.env` from the repository
root) and Vite on `http://localhost:5173`, which serves the web app under `/web/` and proxies `/api` to the server. Open
**http://localhost:5173/web/**. The development database is `apps/server/data/words.db`.

**Without a bot** — set `DEV_AUTH=1` in `.env`, restart `pnpm dev` and press «Увійти як тестовий користувач» on the
landing page. You are signed in as a fake user (id `DEV_USER_ID`, default `1`). The development login exists only on
this machine: the server refuses to start with `DEV_AUTH` in production, on a non-loopback `HOST` or together with a
public HTTPS `PUBLIC_URL`, and the route answers 404 to anything that was forwarded by a tunnel or a proxy.

**With a bot (long polling)** — put the token of your **development** bot into `BOT_TOKEN` and restart. Talk to the dev
bot; `/app` gives a one-time login link for `http://localhost:5173/web/`.

> **Never use the production token locally.** A polling process deletes the production webhook and rewrites the bot's
> commands and menu button. The server refuses to poll a token that has a webhook and says so in its log; setting
> `BOT_MODE=polling` overrides that refusal and really takes the bot over.

Set `DEV_USER_ID` to your own Telegram user id to see, through the development login, the cards you added with the dev bot.

`pnpm build && pnpm start` runs the production build locally on `http://localhost:3000/web/` (`NODE_ENV=production` is
forced, so a `.env` that still contains `DEV_AUTH` makes it refuse to start — on purpose). In production mode the
server listens on every interface and trusts a reverse proxy by default: for a run without one, put `HOST=127.0.0.1`
and `TRUST_PROXY=false` into `.env`.

## 3. Trying the Mini App locally

Telegram opens Mini Apps only from a public HTTPS address, so the local Vite server needs a tunnel.

1. **Remove `DEV_AUTH` from `.env`.** The tunnel is reachable by everyone who can see the bot's buttons; the server
   refuses to start with `DEV_AUTH` and a public HTTPS URL.
2. Start a tunnel to the Vite port: `cloudflared tunnel --url http://localhost:5173` (or `ngrok http 5173`).
3. Put the printed `https://…` origin into `.env` as `PUBLIC_URL` (the origin only: no `/web/`, no trailing slash) and make sure
   `BOT_TOKEN` is the token of the **development** bot.
4. Restart `pnpm dev`. The dev bot now has the menu button «Слова», and `/start` and `/app` show «📱 Відкрити застосунок».
5. When you are done: stop the tunnel, remove `PUBLIC_URL` from `.env` and restart — the menu button is reset to the
   command list.

## 4. Tests and checks

| Command | What it does |
|---|---|
| `pnpm check` | type check of all workspaces, every test, both builds — the gate before a deploy |
| `pnpm test` | every test of the three workspaces in one vitest run (`pnpm --filter @words/core test` etc. for one) |
| `pnpm typecheck` | `tsc --noEmit` in the three workspaces |
| `pnpm build` | `apps/web/dist/` (Vite) and `apps/server/dist/main.js` (esbuild) |
| `pnpm smoke` | after `pnpm build`: boots the built server on a free port with a temporary database and exercises it over real HTTP — static files, development login, cards, training, statistics, undo, clean shutdown, refused configurations |

`node scripts/smoke.mjs --api-only http://127.0.0.1:5173` runs only the API part of the smoke test against a server
that is already running with `DEV_AUTH=1` — here through the Vite proxy of `pnpm dev`. It expects a development user
without cards (a fresh database).

No test talks to Telegram or to the network.

## 5. Production on a VPS

One server, one domain, two inputs: `DOMAIN` and `BOT_TOKEN`. Docker Compose runs the application container (API + bot +
web app, SQLite on a named volume) behind Caddy, which obtains and renews the HTTPS certificate by itself. The bot
works by webhook; nothing has to be configured in Telegram by hand. The `Caddyfile` registers the two paths separately
(`/api*` → backend, `/web*` → frontend) and redirects the bare domain to `/web/`.

1. **DNS**: create an **A record (IPv4)** for the domain that points at the server. This is mandatory: Telegram delivers
   webhooks over IPv4 only. Do **not** add an AAAA record unless IPv6 is enabled for Docker on the server: it is not
   sufficient on its own, and with an IPv4-only Docker network every IPv6 visitor reaches the app from the same
   internal address, so they all share one login rate limit.
2. **Firewall**: open ports 80 and 443 (TCP) and 443 (UDP).
3. Install Docker with the Compose plugin.
4. Get the sources onto the server (clone the repository).
5. `cp .env.example .env` and fill in `BOT_TOKEN` (the **production** bot) and `DOMAIN` (the host name only, e.g.
   `words.example.com`).
6. `docker compose up -d --build`
7. Check: `docker compose ps` shows `app` as *healthy* and `caddy` as *running*; `https://<domain>/web/` opens the
   landing page; `https://<domain>/api/health` answers `{"ok":true}`; the bot answers `/start`. Then go through the
   [first-deploy checklist](#6-first-deploy-checklist-for-the-owner).

**Logs**: `docker compose logs -f app` (JSON lines; one line per request; rotated at 5 × 10 MB per container). Tokens,
login links, message texts and request bodies are never logged.

**Updating**: `git pull && docker compose up -d --build`. The webhook stays registered and Telegram keeps the updates
that arrive while the container restarts.

**What compose pins.** `HOST`, `PORT`, `DATABASE_PATH`, `WEB_DIST`, `NODE_ENV`, `PUBLIC_URL` (derived from `DOMAIN`) and
`TRUST_PROXY` are set by `docker-compose.yml` itself; values for them in `.env` are ignored there. `.env` may carry
optional overrides such as `WEBHOOK_SECRET`, `LOG_LEVEL` or `DEFAULT_TIMEZONE`.

**Behind your own reverse proxy or ingress** (instead of the bundled Caddy): run the `app` service alone, set
`PUBLIC_URL=https://<domain>` and `TRUST_PROXY=true`, and register two routes on the domain **without stripping the
prefix** — `/api` (and everything below it) and `/web/` (and everything below it) — both to `app:3000`. Nothing else
of the domain is needed: the webhook, the health check and the login links all live under these two paths. The proxy
must append the client address to `X-Forwarded-For` (every common one does). To host the frontend as plain static
files instead, serve `apps/web/dist` at `/web/` with a fallback to `/web/index.html` for paths without a file
extension, and send the `Content-Security-Policy` of `apps/server/src/http/static.ts` with the HTML.

**The application port is not published**, and it must stay that way: the app trusts the proxy in front of it for the
client address (`TRUST_PROXY=true`). If you ever expose the container directly — `docker run -p 3000:3000` or your own
compose file without a reverse proxy — set `TRUST_PROXY=false`, otherwise any client can choose the address the login
rate limit counts it under.

## 6. First-deploy checklist (for the owner)

Everything below needs the real bot token, the real domain or a real phone, so it could not be checked before the
hand-over. Do it once after the first deploy; each item says what to do and what to expect.

**Server and Telegram**

- [ ] `docker compose ps` — `app` is *healthy*, `caddy` is *running*.
- [ ] `docker compose logs app | grep -i "receiving updates"` — one line `the Telegram bot is receiving updates` with
      `"mode":"webhook"` and your bot's username. A line `BOT_TOKEN was rejected by Telegram` means the token is wrong.
- [ ] Wait six minutes, then `docker compose logs app | grep -i webhook` — there must be **no**
      `Telegram could not deliver updates to the webhook` (certificate, DNS or IPv6 problems surface there) and no
      `Telegram webhook is not registered for this server` (another process is using the same token).
- [ ] In the chat with the bot: `/start` answers; the command menu lists twelve commands; the button next to the
      message field says «Слова».
- [ ] Send `der Hund --- собака`, then `/train`, type `собака`, press «⏹ Стоп», then `/stats` and `/words`.

**Mini App inside Telegram** (phone and Telegram Desktop)

- [ ] Press the menu button «Слова»: the app opens **already signed in** and shows the card you just added. (This
      proves that the Telegram script loads under the Content-Security-Policy and that the launch data is accepted.)
- [ ] The colours follow the Telegram theme: switch Telegram between its light and dark theme and reopen the app.
- [ ] Settings shows no «Вийти» row inside Telegram, and «Вийти на всіх пристроях» keeps the Mini App signed in.

**Training keyboard on phones** — on **iOS** and on **Android**, inside Telegram: open Training → «Почати».

- [ ] The answer field is focused and the keyboard is open; the question, the field, the keys `ä ö ü ß` (when German is
      to be typed) and «Перевірити» / «Не знаю» are all visible above the keyboard.
- [ ] Tapping `ä ö ü ß`, «Перевірити» and «Не знаю» does **not** close the keyboard; after a verdict the next
      question appears with the keyboard still open.
- [ ] On a small phone (iPhone SE size) the same holds; the top row with «Завершити» may be partly scrolled out while
      the keyboard is open — scroll up to reach it.
- [ ] Nothing is hidden under the notch or the home indicator; the system Back button / swipe closes an open sheet first.

**Browser login**

- [ ] `/app` → «📋 Скопіювати посилання» → paste into the address bar of a desktop browser: you are signed in. Pasting
      the same link again shows that it is no longer valid.
- [ ] `/logout` in the chat → reload the browser tab: the landing page appears.

**Operations**

- [ ] Run the backup command of [Backup and restore](#9-backup-and-restore) once and keep the file somewhere else.
- [ ] Restart the server (`docker compose restart app`) and confirm that the bot still answers and the cards are there.

## 7. Running the image without a domain

```sh
docker compose -f docker-compose.local.yml up --build
```

runs the production image on `http://localhost:3000/web/` (published on the loopback interface only) with long polling: the
bot works fully in the chat, browser login works through the copied link from `/app`, the Mini App is unavailable
(no HTTPS). Without `BOT_TOKEN` the stack starts too, but nobody can sign in: the development login does not exist in
the production image.

**Use a separate bot token here.** With the token of a bot that is live elsewhere by webhook, this stack refuses to poll
and says so in its log; forcing it with `BOT_MODE=polling` takes the production bot offline until production's
self-check takes it back.

## 8. Configuration reference

All configuration comes from environment variables, read once at startup: from `.env` in the repository root under
`pnpm dev` / `pnpm start`, from the compose file (plus an optional `.env` next to it) in Docker. A configuration error
prints every problem at once and the process exits with code 1.

| Variable | Default | Meaning |
|---|---|---|
| `BOT_TOKEN` | *(unset)* | Telegram bot token from @BotFather. Unset or blank → the bot is disabled (a warning is logged) and everything else works. |
| `BOT_TOKEN_EN` | *(unset)* | Token of the **English** bot. The same process serves a second tenant for learning English: web app at `<PUBLIC_URL>/web/en/`, API and webhook under `<PUBLIC_URL>/api/en/…`, its own database, no grammar modules. Unset → the English bot is disabled, `/web/en/` still answers. Must differ from `BOT_TOKEN`. |
| `DATABASE_PATH_EN` | `DATABASE_PATH` with `-en` before `.db` | SQLite file of the English tenant (Docker: `/data/words-en.db`). |
| `WEBHOOK_SECRET_EN` | derived from `BOT_TOKEN_EN` | Like `WEBHOOK_SECRET`, for the English bot. |
| `DOMAIN` | – | **Compose only**: the public host name. `docker-compose.yml` turns it into `PUBLIC_URL=https://$DOMAIN` and into Caddy's site address. Its DNS A record (IPv4) must point at the server. |
| `NODE_ENV` | `development` | `development` \| `production` \| `test`. `production` forbids `DEV_AUTH`. The Docker image, both compose files and `pnpm start` set `production`. |
| `HOST` | `127.0.0.1`; `0.0.0.0` in production | Listen address. Pinned to `0.0.0.0` by both compose files. |
| `PORT` | `3000` | Listen port (1–65535). Pinned to `3000` by both compose files. |
| `DATABASE_PATH` | `./data/words.db` | SQLite file; a relative path resolves against the server's working directory (`apps/server` under `pnpm dev`). The directory is created. Docker: `/data/words.db`. |
| `PUBLIC_URL` | `http://localhost:5173` in development; `http://localhost:<PORT>` in production | The origin of the domain: an absolute `http(s)` URL without path, query or fragment. Drives the Mini App URL and the menu button (`<PUBLIC_URL>/web/`), login links (`<PUBLIC_URL>/web/login#token=…`) and the webhook URL (`<PUBLIC_URL>/api/tg/webhook`). "Public HTTPS" = `https` and not a loopback host. |
| `BOT_MODE` | `auto` | `auto` \| `polling` \| `webhook`. `auto` = `webhook` in production with a public HTTPS `PUBLIC_URL`, otherwise `polling`. An explicit `polling` also means "take this bot over even if a webhook is registered". |
| `WEBHOOK_SECRET` | derived from `BOT_TOKEN` | Secret Telegram must send with every webhook delivery; 1–256 characters `A-Za-z0-9_-`. |
| `DEV_AUTH` | off | Enables the development login. **Startup fails** when it is combined with `NODE_ENV=production`, a public HTTPS `PUBLIC_URL`, or a `HOST` other than `127.0.0.1` / `::1` / `localhost`. |
| `DEV_USER_ID` | `1` | User id of the development login. |
| `DEFAULT_TIMEZONE` | `Europe/Kyiv` | IANA zone of users until a web client reports their own. |
| `LOG_LEVEL` | `info` | `fatal` \| `error` \| `warn` \| `info` \| `debug` \| `trace` \| `silent`. Logs are JSON lines on stdout. |
| `WEB_DIST` | `apps/web/dist` | Directory of the built web app. Docker: `/app/web`. A directory without `index.html` → the API only. |
| `TRUST_PROXY` | `true` in production, otherwise `false` | `true` → the address the reverse proxy reports (the last entry of `X-Forwarded-For`) is the client address that the login rate limit counts; exactly one proxy hop is trusted. Use it **only** behind a reverse proxy such as the Caddy of `docker-compose.yml`; set it to `false` whenever clients reach the app directly. |

## 9. Backup and restore

The database is one SQLite file in WAL mode; copying `words.db` alone while the app runs can miss recent writes. Use
SQLite's online backup through the driver that is already in the image:

```sh
docker compose exec app node -e "require('better-sqlite3')('/data/words.db').backup('/data/backup.db').then(()=>console.log('ok'))"
docker compose cp app:/data/backup.db ./words-$(date +%F).db
```

Restore — exactly these commands; the file must end up owned by `node`, the user the app runs as (a root-owned file
puts the app into a crash loop):

```sh
docker compose stop app
docker compose run --rm --no-deps -u root -v "$PWD:/backup:ro" app \
  sh -c 'cp /backup/words-YYYY-MM-DD.db /data/words.db && rm -f /data/words.db-wal /data/words.db-shm && chown node:node /data/words.db'
docker compose start app
```

For the stack without a domain add `-f docker-compose.local.yml` after `docker compose` in every command.

**Never open the live database from the host** (`sqlite3 data/words.db`, Python, a GUI) while the container runs. On
Docker Desktop/OrbStack the bind mount is a shared filesystem, so the host process and the app do not share SQLite's
WAL index (`-shm`), and a host-side `.backup` or checkpoint can write zeroed pages into the file — this corrupted the
production database once. Back up from inside the container as above (or `VACUUM INTO` through the app's driver), or
stop the container first.

Recommended: run the two backup commands from cron on the host (daily is plenty), keep a few weeks of files and copy
them off the server. The Caddy volume (`caddy_data`) holds only certificates, which Caddy can obtain again.

## 10. Troubleshooting

**The production bot stopped answering after I ran the project locally.** The local run took the token: a polling
process deletes the webhook and rewrites the commands and the menu button. Stop the local process; production notices
within five minutes, logs `Telegram webhook is not registered for this server … Re-registering.` and restores
everything. Then create a separate bot for development.

**The site works but the bot is silent.** Check that the domain has an **A record (IPv4)** pointing at the server, and
look for `Telegram could not deliver updates to the webhook: …` in `docker compose logs app` — the reason Telegram
gives (`last_error_message`) is in that line. `BOT_TOKEN was rejected by Telegram` means a wrong token.

**`Polling was stopped by Telegram (409)`.** Two processes poll with the same token, or a webhook was registered
meanwhile. Stop the other process; this one checks again after 30 seconds by itself.

**`BOT_TOKEN has an active webhook at … Refusing to poll`.** You started a local run with the token of a bot that is
live elsewhere. Use the development bot's token.

**The certificate is not issued.** `docker compose logs caddy`: the domain must resolve to this server and ports 80 and
443 must be reachable from the internet.

**The «Відкрити застосунок» button or the menu button is missing.** `PUBLIC_URL` is not a public HTTPS address
(locally: start a tunnel, section 3; in production: `DOMAIN` is set and compose derives it).

**`DEV_AUTH must not be …` at startup.** Remove `DEV_AUTH` from `.env` on the server, and locally before you start a
tunnel or run `pnpm start`.

**The development login answers 404.** The request was forwarded (a tunnel, a proxy, a `Host` other than `localhost`):
open `http://localhost:5173/web/` directly.

**The login link "opens the wrong browser" on a phone.** The «🌐 Відкрити в браузері» button opens Telegram's in-app
browser and the session stays there. To sign in elsewhere, use «📋 Скопіювати посилання» and paste the link into the
address bar of the browser you want. A link works once and for ten minutes; `/app` issues a new one (and cancels the
earlier ones).

**A phone or a laptop was lost, or a login link went to the wrong chat.** Send `/logout` to the bot (or use Settings →
«Вийти на всіх пристроях»): every web session and every unused link stops working.

**Everybody gets "too many requests" when signing in.** The app sees all clients under one address: it runs behind a
proxy with `TRUST_PROXY=false`, or IPv6 visitors arrive through an IPv4-only Docker network (remove the AAAA record).

**`ERR_PNPM_IGNORED_BUILDS` during `pnpm install`.** pnpm 11 runs dependency build scripts only when
`pnpm-workspace.yaml` decides them under `allowBuilds` (`better-sqlite3: false`, `esbuild: true`). If pnpm added a
placeholder for a new package there, set it to `true` or `false` and install again. Do not delete the
`minimumReleaseAgeExclude` block of that file.

**The app restarts in a loop after a restore.** The database file is owned by root: repeat the restore commands of
section 9 exactly (they end with `chown node:node`).

## 11. Project structure

```
words-learn/
├── packages/core/        @words/core — the rules, pure TypeScript: text normalisation, card-line parsing,
│                         answer checking, scheduling, days and streaks, shared Ukrainian copy, API schemas
├── apps/server/          @words/server — the one Node process
│   ├── src/config.ts     environment → configuration
│   ├── src/db/           SQLite: pragmas, migrations
│   ├── src/services/     users, settings, cards, training, statistics, sessions, bot conversation state
│   ├── src/http/         Fastify app: the JSON API, the webhook route, static files of the web build
│   ├── src/bot/          grammY bot: commands, text routing, inline keyboards, messages, runtime
│   ├── src/main.ts       entrypoint: config → database → services → bot → HTTP → signals
│   └── test/             services, http, bot and cross-surface integration tests
├── apps/web/             @words/web — the React SPA (Training, Words, Statistics, Settings)
├── scripts/smoke.mjs     end-to-end boot test of the built server
├── Dockerfile            multi-stage image of the single process
├── docker-compose.yml    production: app + Caddy (HTTPS for $DOMAIN)
├── docker-compose.local.yml   the same image on http://localhost:3000, no domain
├── Caddyfile
└── .env.example
```

The bot and the web app are adapters over the same services: neither contains a business rule, which is why a card
added in the chat is in the web list a moment later and both show the same statistics.
