# Activity Tracker for iOS

`swift test --package-path TrackerCore` and a build of the `ActivityTracker` scheme must both pass before a commit. Run them from `ios/`.

- `TrackerCore` holds all rules and has no UI. Views never compute totals, streaks or goals; they read a `Summary` from `Ledger`.
- Every write goes through `TrackerStore`. It stamps `updatedAt`, flags the change for upload and notifies the other process.
- Deletes are soft (`deletedAt`). A `Completion` with `done == false` is a stored tombstone: never drop the row.
- Stamp with `now.stamp(after:)` so an edit always beats the record it replaces, even if another device's clock is ahead.
- The JSON format is shared with the web app. `endedAt`, `note` and `deletedAt` must be written as `null`; absent optional activity fields must be omitted, because the web app rejects `null` there.
- Weeks start on Sunday in both apps. Changing it here alone would make streaks disagree.
- Never write an entry that ends at or before its start, even a deleted one. The web app rejects the whole file.
- The app and the widgets are separate processes sharing one SQLite file in the app group.
- Destructive actions are labelled buttons, never gestures.
- `unknownFields` holds synced fields this version does not understand. Carry it over whenever you rebuild an existing record. When the app learns one of those fields, the migration must move its stored value out of `unknown_fields`.
