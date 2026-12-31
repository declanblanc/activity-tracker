# Activity Tracker

Habits you check off and time you track, in one offline-first app.

[![CI](https://github.com/declanblanc/activity-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/declanblanc/activity-tracker/actions/workflows/ci.yml)

| Folder | What it holds |
| --- | --- |
| [`web/`](web/README.md) | The installable web app, and the Cloudflare Worker both apps sync through |
| [`ios/`](ios/README.md) | The native iOS app, with widgets and Shortcuts |
| [`spec/`](spec/README.md) | Scoring cases both apps are tested against |

The apps share no code. They share a JSON format, so sync and backups work across both, and the cases in `spec/`, so the same records give the same streaks and totals.

[AGENTS.md](AGENTS.md) records what has to stay the same in both.
