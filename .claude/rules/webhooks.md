---
paths:
  - '**/webhooks/**'
  - '**/*{w,W}ebhook*'
---

# Webhooks

A webhook (`webhooks` table, `db/schema/webhooks.ts`) sends the public announcements and the finished tournaments to a
receiver outside LanLoft, as generic JSON or as a Discord message (`WebhookFormat`), for the events it chose
(`WebhookEventKind`: `announcement`, `tournamentFinished`, stored comma-separated and read with `splitEvents`). The
contracts live in `packages/shared/src/api/admin/settings/webhooks.schema.ts`; the organizers' guide, with the JSON
contract, is the **Webhooks** section of `apps/docs/guide/settings.md`, so a change of the payload changes it too.

## Admin routes

`routes/admin/settings/webhooks/` (permissions `settingsWebhooksList` for the list and the failed deliveries,
`settingsWebhooksEdit` for the rest, both in `ADMIN_ONLY_PERMISSIONS` and granted to `admin` by the migration
`20261228150529_webhooks`): list, create, edit, remove, `POST /:id/test`, `GET`/`DELETE /:id/failed`. The URL is a
secret: no answer carries it, the list sends `urlHint` (`urlHintOf` in `db/repository/Webhooks.ts`: scheme, host and the
last 4 characters), the edit keeps the stored URL when the body has none, and create and edit name it in
`config.auditSecretKeys`, so the audit log redacts it. `helper/checkWebhookUrl.ts` refuses a URL without https
(`webhookUrlNotHttps`), one with a user name or password (`webhookUrlCredentials`: fetch refuses to send it and quotes
the URL, password and all, in its error) and one whose host resolves to a private, loopback or link-local address
(`webhookUrlNotPublic`, `services/webhooks/assertPublicAddress.ts`, which also blocks the IPv6 ranges that carry an
IPv4 address: IPv4-compatible, NAT64 (the well-known `64:ff9b::/96` and the local-use `64:ff9b:1::/48`), 6to4
and its relay range `192.88.99.0/24`, Teredo, and site-local); a failed lookup is refused too. The test sends
"This is a test message from LanLoft." as an announcement through `fastify.webhook.send` (no delivery, no retry) and
answers `{ outcome: 'answered', status }` or `{ outcome: 'failed', error }`. The webhooks publish no live-update topic.

## Deliveries and the sender

A delivery (`webhookDeliveries` table, `WebhookDeliveriesRepository`) is one event for one active webhook that
subscribed to it, with its payload formatted when it is stored (`services/webhooks/formatPayload.ts`, English texts,
`allowed_mentions: { parse: [] }` for Discord) in every format: `payload` is a JSON object of the format to its body,
and `findOldestDue` hands the sender the body of the format the webhook has when it sends (`bodyOf`; a payload without
one is sent as stored), so a switch of the format meets the deliveries still waiting for a retry. `enqueue` takes the user who caused the event
(`causedBy`, null when unknown) and stores nothing when that user `isSimulated`, so the party simulation's
announcements and finished tournaments never leave LanLoft. The triggers store them:

- `services/announcements/sendAnnouncement.ts`, through `announcementWebhooks(fastify)` with the `authorId`, for an
  announcement to everyone (a scheduled one when it goes out), never for a targeted one, after the announcement is committed; a failed
  store is only logged.
- `services/webhooks/TournamentFinishedWebhook.ts` in the transaction of a tournament change
  (`routes/gaming/tournaments/helper/finishedWebhook.ts`, with the user of the request as `actorId`), only when the change moves the tournament into finished; the
  podium is the places up to 3 of the standings, every team on a shared place included (the Discord embed shows at most 25 fields, Discord's limit: 24 teams and a last field "+N more"; with team names of 64 characters it stays below the 6000 characters of an embed). It wakes the sender after the
  commit.

`helper/WebhookSender.ts` (`fastify.webhook`, started only with `sendWebhooks`, which `startServer.ts` sets, so the
tests keep what they stored) sends the oldest due delivery one at a time: `wake()` after a store, otherwise a poll
every 30 s. A request is a POST with `content-type: application/json`, no redirects (`redirect: 'manual'`), a 10 s
timeout and the address check again before each request. The check alone would let the name resolve anew when the
socket connects (DNS rebinding), so the request goes through `services/webhooks/publicFetch.ts`: undici's `fetch`
(the npm package, as an `Agent` of it does not mix with the fetch Node bundles) with an `Agent` whose `connect.lookup`
is `createPublicLookup` of `assertPublicAddress.ts`, which refuses a private address with `NotPublicAddressError`;
the sender counts that as refused like the check before. Node skips the lookup for an IP literal, which the check
before covers. A URL with credentials is not sent (`lastError` says so), and a failure message never carries the URL
(`describeFailure` replaces it with `<webhook URL>`), as it is stored and shown. A 2xx deletes the delivery; any
other outcome counts an attempt and waits 1, 5 and 15 minutes (`WEBHOOK_MAX_ATTEMPTS` = 4), and a delivery with every
attempt used stays as failed with its `lastError`. A 429 with `retry_after` (Discord's body) or `Retry-After` waits as asked without counting
an attempt, up to three times per delivery (`MAX_RATE_LIMITS`), at most 15 minutes (`MAX_RETRY_AFTER_MS`); a 429 beyond
those, without either, or asking for a longer or non-finite wait counts an attempt like any other failure. `nextAttemptAt`
holds milliseconds (`fsp: 3`), so a wait under a second isn't cut to a time that is already due. `stop()` (the `onClose`
hook, which a SIGTERM and the restart after a restore wait on) lets the run finish the delivery in flight and leave the
rest for the next start, rather than sending the whole backlog first. A delivery of
an inactive webhook waits and goes out once it is active again, to its URL and in its format as they are then. The
bodies, with their envelope `sentAt`, are fixed when the delivery is stored, so every retry in the same format sends
the same body. The archive's wipe (`services/parties/wipeParty.ts`) deletes the deliveries
and keeps the webhooks. A restore deletes the deliveries the backup still had on their way (attempts left) right after
the dump in the import session (`databaseClient.ts`, guarded by the table's existence, as an older backup lacks it), so
days-old announcements and results don't go out late; the failed ones stay. The dump commits the backup's deliveries
before that delete, so the sender pauses while the restore lock is held (`isPaused: isRestoreRunning` in
`createServer.ts`, read before each delivery) and the poll can't send them in between.

## Frontend

The **Webhooks** tab of `pages/admin/settings.vue` (shown with `settingsWebhooksList`) holds
`components/pages/admin/settings/SettingsWebhooks.vue`, which loads the list itself (`useWebhooks` in
`composables/admin/`), shows the failed count per webhook with its list and clear button, and offers the test, edit
and delete with `settingsWebhooksEdit`; the test result stays under the row until closed.
`components/dialogs/pages/DialogWebhook.vue` starts a new webhook with both events, JSON and active, leaves the URL
empty on an edit (sent only when typed), checks https before the request and shows `webhookUrlNotPublic`,
`webhookUrlNotHttps` and `webhookUrlCredentials` under the URL field (the `onError` of `useApiCall`).
