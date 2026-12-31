# Attendee profiles: open issues

These are the minor findings the reviews of `feat/attendee-profiles` deferred. None of them blocks the feature.

## Fixed since the review

- `admin/users/edit.route.spec.ts` now checks that `usersEdit` publishes `LiveUpdateTopic.ATTENDEES`.
- `profile/detail.route.spec.ts` now asserts the status code (400) of the `userNotFound` answer.
- `ProfileCard.spec.ts` covers the read-only mode: without `profileEdit`, every field is read-only and there is no save button.
- The handles on the attendee cards are copied through `CopyToClipboard`, so copying works over plain http (fixed in 5b48b89).
- A new username that equals another user's nickname is refused (fixed in da20e03).

## Backend

- **Deadlock risk from the all-row lock.** `Users.updateProfile` locks every user row to serialize nickname claims. Concurrent user writes wait briefly. Nobody has checked other code that updates several users at once for a deadlock.
- **The name check outside a transaction.** `register`, `usersCreate` and `usersEdit` call `Users.isNameTaken` without a lock. Two people claiming the same name within milliseconds could both get it, and an admin would have to rename one.
- **The length is checked before trimming.** AJV checks `maxLength` on the raw value, so a value at the limit plus surrounding spaces is refused although the stored value would fit.
- **`LOWER(col) = ?` scans the users table.** The nickname and username comparisons can't use an index. That's fine at LAN scale.
- **ETI keys are lowercased in JS.** The attendee list lowercases the ETI keys in JS instead of through the DB collation, so the two can disagree on accented names.
- **The edit spec relies on AJV coercion.** `profile/edit.route.spec.ts` depends on AJV coercing `null` to `''`.
- **404 is declared, 400 is answered (older code).** `password.route.ts` and `admin/users/edit.route.ts` declare a 404 response, but `userNotFound` answers 400.
- **A repeated union in the shared schema.** `listAttendees.schema.ts` repeats `Type.Union([Type.String(), Type.Null()])`, and a `nullableString` helper would shorten it.

## Frontend

- **The length limits are written twice.** `ProfileCard.vue` hard-codes the 32/8/64 limits that `profile.schema.ts` already defines.
- **Two messages for one error.** `nicknameTaken` shows both the toast and the field error.
- **`?seat=` is read only on mount.** `seating.vue` reads the query once, so a query change on the same route is ignored.
- **The attendee page can fetch twice.** ATTENDEES and PLAYING arriving almost together cause two fetches.
- **All copy buttons share one label.** Every `CopyToClipboard` button on an attendee card is labelled `copyToClipboard`, so a screen reader can't tell the handles apart.
- **`useAttendees.spec.ts` never failed first.** It was written after the composable, so it was never seen failing.
