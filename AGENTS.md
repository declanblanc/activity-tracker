# Activity Tracker

Two native implementations of one app: `web/` (React PWA and its sync Worker) and `ios/` (SwiftUI). Each has its own `AGENTS.md`; read the one for the code you are changing.

- Scoring must agree: streaks, goals and totals. Change a rule in `spec/scoring.json` first, then in both apps in the same PR.
- The JSON format is shared by sync and backups. Change `web/src/data/transfer.ts` and `ios/TrackerCore/Sources/TrackerCore/Transfer/TransferFile.swift` in the same PR.
- Add a synced field to an activity, entry or check-off as optional. iOS keeps ones it does not know, including through edits. The web keeps them too, except when it edits an entry or a check-off, so teach the web a new field first.
- Bump `formatVersion` in both apps for a new top-level list, which older versions drop, or a new value for `measure`, `display` or `targetPeriod`, which makes older versions refuse the whole file.
- Keep the palette and icons the same: `web/src/lib/palette.ts` and `ios/TrackerCore/Sources/TrackerCore/Palette.swift`.
- Screens, widgets and wording may differ.
