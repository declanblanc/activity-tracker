# Activity Tracker

Two native implementations of one app: `web/` (React PWA and its sync Worker) and `ios/` (SwiftUI). Each has its own `AGENTS.md`; read the one for the code you are changing.

- Scoring must agree: streaks, goals and totals. Change a rule in `spec/scoring.json` first, then in both apps in the same PR.
- The JSON format is shared by sync and backups. Change `web/src/data/transfer.ts` and `ios/TrackerCore/Sources/TrackerCore/Transfer/TransferFile.swift` in the same PR.
- iOS drops fields it does not know and uploads the whole database, which erases them on every device. Never write a new synced field until the released iOS app reads and writes it, or bump `formatVersion` in both apps.
- Keep the palette and icons the same: `web/src/lib/palette.ts` and `ios/TrackerCore/Sources/TrackerCore/Palette.swift`.
- Screens, widgets and wording may differ.
