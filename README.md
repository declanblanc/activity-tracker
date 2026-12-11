# Activity Tracker

Habits you check off and time you track, in one offline-first app.

[![CI](https://github.com/declanblanc/activity-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/declanblanc/activity-tracker/actions/workflows/ci.yml)

Some things you just **check off**: stretched today, took the pills, wrote something. One tap a day, and what you want to see is a wall of filled squares and a streak.

Other things you want the **hours** for: deep work, sleep, a fast. You flip a timer on and off, possibly several at once, and what you want to see is where the day went.

Activity Tracker does both on one screen. There is no account and no subscription: it is an installable PWA backed by a local database, so every screen works with no network.

## Features

- A contribution grid and streak for each habit, with a daily, weekly or monthly goal.
- Timers that can run at the same time, with history by day, week, month or year.
- Every activity can be both checked off and timed. A day with tracked time counts as checked off.
- JSON export and import, CSV export, and optional sync between devices.

## Quick start

```bash
git clone https://github.com/declanblanc/activity-tracker.git
cd activity-tracker
npm install
npm run dev
```

In development, Settings has a button to load sample data. CI runs Node.js 24.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server. No service worker and no sync API. |
| `npm run build` | Typecheck and build to `dist/`. |
| `npm run preview` | Serve the production build, to test the service worker and update prompt. |
| `npm run dev:worker` | Serve the build behind the Worker with a local D1 and sync token `dev-token`, to test sync. |

`typecheck`, `lint` and `test` run the remaining checks. CI runs all four on every push.

To test sync between two devices locally, run `npm run dev:worker` and open both `http://localhost:8787` and `http://127.0.0.1:8787`. Each origin gets its own database.

## Your data

Everything lives in IndexedDB on the device. Clearing site data erases it unless sync is on or you have an export.

Settings → Data has four options:

- Export JSON writes everything, deletions included.
- Import JSON merges a backup in, keeping the newer copy of each record, so an old backup cannot undo later changes.
- Replace all data overwrites everything with a backup.
- Export CSV is for spreadsheets and cannot be imported back.

## Sync

Sync is optional. A Cloudflare Worker stores the whole database as one JSON blob in D1, behind a shared token. Paste the same token into Settings → Sync on each device to turn it on. Each device merges the server's copy into its own and uploads the result; the app always reads the local database.

### Deploying your own

1. Run `npx wrangler login` with a Cloudflare account.
2. Create the database and put its id in [`wrangler.jsonc`](wrangler.jsonc):
   ```bash
   npx wrangler d1 create activity-tracker
   ```
3. Generate a token, save it somewhere safe, then store it as a Worker secret:
   ```bash
   npx wrangler secret put SYNC_TOKEN
   ```
4. Add `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, D1: Edit) and `CLOUDFLARE_ACCOUNT_ID` as GitHub repository secrets.
5. Push to `main`. Once the checks pass, CI applies D1 migrations and deploys.

## Project structure

```text
src/
├── screens/        Activities, Settings, Deleted activities
├── components/     Cards, the activity sheet, forms, heat grid, sync agent
│   └── ui/         Shared primitives
├── data/           Everything that touches Dexie, prefs or the network
├── lib/            Calendar math, formatting, per-day amounts
│   └── accounting/ Goal, streak and total logic
worker/             Cloudflare Worker for sync
migrations/         D1 schema
```

[AGENTS.md](AGENTS.md) records the design constraints.
