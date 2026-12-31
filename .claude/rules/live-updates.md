---
paths:
  - "**/*{l,L}iveUpdates*"
  - "**/{live-updates,liveUpdates}/**"
  - "apps/backend/src/routes/**/*.route.ts"
  - "apps/backend/src/createServer.ts"
  - "apps/frontend/apps/frontend/{pages,components/pages}/**"
---

# Live updates

The backend pushes change events over the websocket `/api/live-updates` (`routes/live-updates/liveUpdates.route.ts`); a message names only the changed topics (`LiveUpdateTopic` in `packages/shared/src/api/liveUpdates/liveUpdates.schema.ts`), and the clients refetch through the normal routes. `LiveUpdatesService` (`src/services/LiveUpdates.ts`) batches the topics published within one second into one message.

- A route that changes data a page shows declares its topics in `config.liveUpdateTopics`, including the topics of what its deletes cascade to (`admin/users/remove.route.ts` publishes those of every table that references the user); the `onResponse` hook in `src/fastify/plugins/liveUpdates.ts` publishes them once the route answered below 400. Writers outside a route call `fastify.liveUpdates.publish([...])`, as `createServer.ts` does for `PlayingService` (it publishes only when a machine's game or player changed, so a repeated report of the same game publishes nothing) and the GameDig poll (`GamedigGameServerPoll`, every 30 s; it publishes only when a server's info changed, and logs a server that stopped answering once, at info, through pino).
- A page refreshes with `useLiveUpdates(topic, refresh)` (`composables/utils/useLiveUpdates.ts`) in place of `useTimeoutPoll`: it refetches on its topic and polls every `pollInterval` only while the connection is down. The one shared connection comes from `plugins/liveUpdates.client.ts` (`createLiveUpdates`), which reconnects with backoff, detects silent drops by ping/pong, and calls every listener once after a reconnect.
- Whatever depends on the current time (e.g. the timetable's running/upcoming status) follows a clock instead of the refetch: `useNow({ scheduler: (callback) => useIntervalFn(callback, pollInterval) })`. Pass the scheduler, since vueuse 15's `useNow` ticks on every animation frame by default and has no `interval` option.
- In frontend specs `useNuxtApp().$liveUpdates` is a disconnected fake, so pages poll as before. Drive it with `publishLiveUpdate(topic)` and `setLiveUpdatesConnected(...)` from `tests/utils/liveUpdates.ts`. When faking `setInterval` (e.g. for `useNow`), fake `clearInterval` with it, or leftover intervals hang `advanceTimersByTimeAsync`.
- In e2e, `waitForLiveUpdates(page)` (`support/nuxt.ts`) waits for the connection; polling is paused from then on, so a change that appears proves the push.
