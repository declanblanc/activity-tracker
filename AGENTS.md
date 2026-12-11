# Activity Tracker

`typecheck`, `lint`, `test` and `build` must all pass before a commit.

- UI never imports Dexie; persistence goes through `src/data/`. Device settings live in `data/prefs.ts`, the only `localStorage` in the app.
- Every mutation stamps `updatedAt`, which sync depends on. Deletes are soft (`deletedAt`).
- Never write `null` or a boolean to an indexed field: IndexedDB drops the record from that index. Use the `OPEN_ENTRY_END` and `NOT_DELETED` sentinels, which never leave `src/data/`.
- `Completion` with `done: false` is a stored tombstone. Never `done ?? true`, `!!done`, or drop the row.
- `measure` is branched on only in `dayAmounts` (`lib/days.ts`) and `formatAmount`. Screens may branch on it to choose components, never to compute numbers. `display` is read only by the Activities list.
- `lib/accounting/` is pure: numbers only, no Dexie, React or date-fns. Calendar math goes through `lib/time.ts`.
- Destructive actions are labelled buttons, never gestures.
- The activity sheet is a top-layer `<dialog>`, so a docked toast fired from inside it renders underneath. Show messages inline there.
- After any styling change, check contrast: 4.5:1 for text, 3:1 for graphics that carry state. Composite each background up the ancestor chain onto a 1×1 canvas, because `getComputedStyle` returns unresolved `oklab(… / 0.08)` for the tint.
