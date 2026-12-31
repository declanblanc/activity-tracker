# Shared scoring cases

[`scoring.json`](scoring.json) says what both apps must compute from the same records. `web/src/lib/spec.test.ts` and `ios/TrackerCore/Tests/TrackerCoreTests/SpecTests.swift` run every case.

To change a scoring rule, change or add a case here first, then make both suites pass.

- `timeZone` applies to every case. The web tests run in it (`web/vite.config.ts`).
- `now` and `entries` are ISO timestamps. Each entry is `[start, end]`, with `null` for a running timer.
- `checkOffs` lists the days checked off.
- `targetAmount`, `thisPeriod` and `total` are days for a `count` activity and milliseconds for a `duration` one.
- `streak` and `longest` are in the goal's period.
