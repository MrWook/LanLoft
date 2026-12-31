# Attendee profiles: open issues

These are the minor findings the reviews of `feat/attendee-profiles` deferred. None of them blocks the feature.

## Fixed since the review

- `admin/users/edit.route.spec.ts` now checks that `usersEdit` publishes `LiveUpdateTopic.ATTENDEES`.
- `profile/detail.route.spec.ts` now asserts the status code (400) of the `userNotFound` answer.
- `ProfileCard.spec.ts` covers the read-only mode: without `profileEdit`, every field is read-only and there is no save button.
- The handles on the attendee cards are copied through `CopyToClipboard`, so copying works over plain http (fixed in 5b48b89).
- A new username that equals another user's nickname is refused (fixed in da20e03).
- **The all-row lock is gone.** A name claim locks the one `userNames` row of the new `locks` table (`Users.withNameLock`) instead of every user row. Only name claims take that row, always before any user row, so it can't deadlock with other user writes. `Users.spec.ts` runs concurrent claims against the database.
- **Every name check runs under the lock.** `register`, `usersCreate`, `usersEdit` and `updateProfile` check and write the name inside `withNameLock`, so two claims of one name run one after the other.
- **The length is checked after trimming.** `profile.schema.ts` checks the length of the trimmed value through a pattern (`PROFILE_FIELD_MAX_LENGTHS`), so surrounding spaces no longer count.
- **The name comparison uses the indexes.** `isNameTaken` compares through the case-insensitive collation of the columns instead of `LOWER()`, and the nickname has an index now.
- **ETI keys match through the DB collation.** The attendee list joins the ETI rows in SQL on the nickname or the username, so accents and case compare like everywhere else.
- **The edit spec no longer relies on AJV coercion.** `nullableString()` keeps a `null` as `null`, and the spec sends and expects the nulls.
- **The declared status matches.** `password.route.ts` and `admin/users/edit.route.ts` declare 400 for `userNotFound`.
- **A `nullableString` helper.** `listAttendees.schema.ts` and the profile schema use `packages/shared/src/api/nullableString.schema.ts`.
- **The length limits are written once.** `ProfileCard.vue` takes them from `PROFILE_FIELD_MAX_LENGTHS`.
- **One message for one error.** `useApiCall`'s `onError` returns true when the field shows the error, which leaves out the toast; `useProfile` does so for `nicknameTaken`.
- **`?seat=` follows the query.** `seating.vue` watches the query, so a change on the same route moves the highlight.
- **The attendee page fetches once per change.** `useLiveUpdates` takes several topics and reloads once per message, and a message names each listener once.
- **Each copy button has its own label.** `CopyToClipboard` takes a `label`, and the attendee card names the platform of the handle.
- **`useAttendees.spec.ts` never failed first.** Kept as it is: the spec covers loading, a failed load and reload, every search field, the cleared search and the permission, and its assertions would fail against a wrong composable.
