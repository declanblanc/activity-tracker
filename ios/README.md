# Activity Tracker for iOS

Habits you check off and time you track, in one offline-first app, with home screen widgets. A native rewrite of the [Activity Tracker](https://github.com/declanblanc/activity-tracker) web app, and it syncs with it.

## Features

- A contribution grid and streak for each habit, with a daily, weekly or monthly goal.
- Timers that can run at the same time, with history by day, week, month or year.
- Every activity can be both checked off and timed. A day with tracked time counts as checked off.
- Widgets that check off habits and run timers without opening the app.
- Shortcuts actions for checking off, starting and stopping.
- JSON backups that open in either app, CSV export, and optional sync.

## Widgets

| Widget | Sizes | Shows |
| --- | --- | --- |
| Today | Medium, large | Your first four or six activities. Reorder them in the app to choose which. |
| Activity | Small, medium, lock screen | One activity you pick. Touch and hold the widget, then Edit Widget. |

## Running it

Requires Xcode 26 and iOS 18 or later. There are no third-party dependencies.

1. Open `ActivityTracker.xcodeproj` and run the `ActivityTracker` scheme.
2. To run on a device, create `Config/Local.xcconfig` with your team:
   ```text
   DEVELOPMENT_TEAM = ABCDE12345
   ```
   If the bundle identifier is taken, set `BUNDLE_ID_PREFIX` there too. The app group follows it.

Debug builds have a button in Settings that loads a year of sample data.

Run the tests without a simulator:

```bash
swift test --package-path TrackerCore
```

## Moving from the web app

Either turn on sync, or export JSON from the web app and import it in Settings → Backup.

## Sync

Sync uses the web app's Cloudflare Worker, unchanged. In Settings → Sync, enter the address where the web app is deployed and the same token as your other devices. The app syncs while it is open; changes made from a widget upload the next time you open it.

## Project structure

```text
App/            Screens and the app model
Widgets/        Widget extension
Shared/         Code compiled into both: database access, charts, intents
TrackerCore/    Swift package: records, scoring, storage, backups, sync
Config/         Build settings, Info.plists and entitlements
```

[AGENTS.md](AGENTS.md) records the design constraints.
