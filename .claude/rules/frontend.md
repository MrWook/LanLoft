---
paths:
  - 'apps/frontend/**'
---

# Frontend (`apps/frontend`)

## Commands

```
yarn dev      # nuxt dev --port=2999 --host
yarn build    # nuxt build
yarn test / yarn test:coverage
yarn lint / yarn typecheck   # typecheck runs `nuxi typecheck`
```

Run a single frontend test file: `yarn test apps/frontend/composables/useUser.spec.ts` (from `apps/frontend`), not `yarn vitest`: Yarn 1 starts the root `node_modules/.bin/vitest`, which links to the backend's copy, so the specs' `vitest` (the frontend's copy) finds no runner and every jsdom spec fails with "Vitest failed to find the runner" in `tests/setup/nuxt.ts`. Both apps run Vitest 5. Yarn keeps a copy of Vitest in each app (its `magic-string` differs from the root's), while `@testing-library/jest-dom` sits in the root, so its own Vitest types would extend the root copy: `apps/frontend/@types/jestDom.d.ts` adds the matchers to the frontend's copy.

## Nuxt layout and conventions

The Nuxt app deliberately does not use Nuxt's default root-level dirs; `nuxt.config.ts` remaps everything one level deeper:

- `srcDir: 'apps/frontend/'` — pages/components/composables/layouts/middleware/plugins live under `apps/frontend/apps/frontend/...`
- `serverDir: 'apps/server'` — Nitro server routes/plugins
- `dir.public: 'apps/public'`
- i18n uses `restructureDir: 'apps/i18n'`, with locale files at `apps/frontend/apps/i18n/locales/{de,en}.json` and `de` as the default locale.

All backend calls go through `composables/utils/useApiCall.ts` rather than raw `$fetch`/`useFetch`: it prefixes the runtime-configured API URL with `/api`, forwards the request's `cookie` header when running on the server (SSR), and drives toast notifications from i18n keys — either `messagePath.success`/`messagePath.error` when a message path is passed, or the generic `server.API_<METHOD>_SUCCEED` keys. A message path without a `.success` key shows no success toast (the check-in switches show the saved state themselves, and `useUsers.approve` toasts the count it approved). Without a message path, an error shows `fetch.errors.<code>`, where `code` is the backend's `ErrorCodes` value sent in the error body (`fastify.customErrors.*` sets it), falling back to `server.API_FAILED` when no such key exists. A new `ErrorCodes` entry therefore needs a matching `fetch.errors.<code>` key in both `de.json` and `en.json`. The optional fourth parameter `onError(code)` also receives that code when a call fails, so a form can mark the field the error belongs to; it returns true when the field shows the error, which leaves out the toast (`useProfile` does so for `nicknameTaken`).

Composables are split into `composables/admin/*` (admin-only features), `composables/pages/*` (page-level data), and `composables/utils/*` (generic helpers like `useApiCall`, `useToast`, `useConfirmationDialog`). They return plain objects, so templates don't unwrap their refs: write `$users.isAllowedToAdd.value`, since a bare `$users.isAllowedToAdd` is the ref object and always truthy. Import vueuse's `useStorage` explicitly from `@vueuse/core`: the auto-imported `useStorage` is Nitro's. Vuetify labs components aren't auto-imported either: import them from `vuetify/labs/<Name>`, like `VVideo` in `components/pages/gaming/livestream/LivestreamPlayer.vue`, which plays the FLV stream of the `livestreamUrl` setting through flv.js. flv.js reads `self` while it is imported, so it is imported dynamically in the browser, once the video element exists: after the viewer presses play, or at once for the autoplaying player of the big screen (`autoplay` renders the element eagerly, since VVideo's own autoplay is skipped while `useDisplay().ssr` is true).

Put a list of `LayoutWidget` cards into a `LayoutWidgetGrid` instead of a `VCol` per card: `LayoutWidget` has a min-width of 300px, and the `VCol` columns, which follow the viewport width rather than the room next to the sidebar, get narrower than that, so the cards overlap. A card whose title users type (a game, a poll, a tournament) gets `wrap-title`, which lets a long title wrap onto further lines instead of cutting it off.

The public big screen `/screen` (`pages/screen.vue`) uses the chromeless `screen` layout (`layouts/screen.vue`), has no menu entry (`auth.global.ts` admits it) and calls only routes without `isPermissionNeeded`; keep it that way, as the hall's display is logged out. Changed panels arrive through the app-wide settings reload (see `live-updates.md`). `SCREEN_PANELS` ends with three panels in `components/pages/screen/`: `poll` (`ScreenPoll`), `seating` (`ScreenSeating`) and `sponsors` (`ScreenSponsors`); the default `screenPanels` is unchanged, so the orga switches them on in the settings. The poll panel shows what `utils/pickScreenPoll.ts` picks with the screen's clock (`now`), the open poll or the closed one of the last hour, and turns empty at the hour without a reload; the screen refetches once when the shown poll is closed but still lacks its counts. The seating panel draws the active plan (`useSeating().apiList()`) as an SVG with `[clanTag] username` next to each occupied chair, the name alone for an occupant without a tag. The sponsors panel shows one sponsor at a time from `useSponsors` (all of them within the panel's time, none for under 3 s) and the name as text for a sponsor without a logo. The same list feeds the sponsors section of the start page.

`middleware/auth.global.ts` lets a user only onto pages whose menu entry they hold, and keeps a user whose `mustChangePassword` is set (from login or me, kept in `useUser`) on `/profile` until `changePassword` clears it, since the backend refuses everything else meanwhile. Whatever the layout requests on every page, such as the header's balance chip (`components/layout/HeaderBalance.vue` through `useOwnBalance`) and the home page's my-weekend block (`useMyWeekend`), therefore requests nothing while the flag is set and loads once it clears: the backend would answer with 403, and its toast would show on `/profile` over the one of the login.

Form rules come from `composables/utils/useFormRules.ts` (`ruleRequire`, `ruleMinLength`, `ruleMinDate`), which translate through `form.validation.*`; a rule of one form only stays in its component. `DialogEditAdd` takes the save as the props `onSave`/`onEdit`, not as emits, so it awaits them and keeps the button disabled meanwhile, and a double click doesn't save twice. A form that edits stored state (`pages/admin/settings.vue`) works on a copy and reloads the stored values after a save, so an unsaved or refused value never shows elsewhere in the app.

A page or section that refetches shows its data through `useLastLoaded(data, initial)` (`composables/utils/useLastLoaded.ts`): `useApiCall` resolves null when a request fails, and the composable keeps the last data that arrived, so a failed reload neither empties the list nor claims there is nothing.

The recap (`pages/general/recap/index.vue`) loads the Hall of Fame in the browser and shows a spinner until the list has arrived once (`isListLoaded` of `useParties`), so neither the server-rendered page nor a failed load claims that no party was archived. `recap/[id].vue` checks the id before asking the server, and a missing party shows the not-found text, not a toast. The archive dialog (`components/pages/admin/settings/DialogArchiveParty.vue`) is shown only with `partiesArchive`, follows `ORDERS` and `BOARD` while it is open (the open money and the lent things), and reloads the money when the server refuses with `partyOpenMoney`, since a group without `ordersAdminReport` sees no money in the recap.

The audit log page (`pages/admin/audit-log.vue`, `useAuditLog`) loads in the browser (`server: false`) like the recap: the composable's state is not part of the server's payload, so a load on the server would leave the table empty after the hydration. It shows each action with the label of the permission groups page (`pages.permissionGroups.permissions.<name>`), and a name without one as it is stored.

Dates show in the time zone of the LAN party, the `timeZone` setting (Europe/Berlin by default), so the server-rendered page and the hydrated one agree whatever zone the server (a container runs in UTC) or the device is set to. `$d` gets the zone through its formats (`plugins/timeZone.ts`); date-fns gets it with every call that formats a date or compares days, e.g. `format(date, 'HH:mm', { in: inTimeZone.value })` with `inTimeZone` from `composables/useTimeZone.ts`. The party days (`lanPartyStart`, `lanPartyEnd`) are calendar days stored as midnight UTC, so they are read in UTC (`FormDayTimePicker`, the settings form), not in the party's zone. The timetable calendar (VCalendar knows no zone) and the date fields of the dialogs render in the browser only and stay in the device's zone. Specs build these dates as UTC instants and expect the Berlin time, so they pass on a machine in any zone (try `TZ=UTC yarn test`).

## Testing

Frontend specs are colocated `*.spec.ts` files, run by plain Vitest without a Nuxt runtime:

- `apps/frontend/tests/setup/nuxt.ts` provides Nuxt's auto-imports as globals: Vue's API and the vueuse helpers (`useTimeoutPoll`, `useNow`, `useIntervalFn`) for the whole run, plus fakes of `useState`, `useRuntimeConfig`, `useNuxtApp`/`useI18n` (`t` returns the key, `$liveUpdates` is disconnected), `useAsyncData` (starts the handler right away and returns a promise that carries `data`, `status` and `refresh`, with `data` undefined until the handler resolves, so `await useAsyncData(...)` behaves like Nuxt's), `useHead`, `$fetch`, `navigateTo`, … fresh for every test. When app code starts using another auto-import, add it there rather than stubbing it per spec.
- Component specs start with `// @vitest-environment jsdom` and render through `renderComponent`, or `renderAsyncComponent` for an async setup such as `await useAsyncData(...)`, from `tests/utils/renderComponent.ts`. It installs Vuetify, stubs `NuxtLink`/`ClientOnly` and registers the auto-imported `LayoutWidget*` components. The specs' Vuetify runs without `ssr: true`, unlike the app's (`plugins/vuetify.ts`), so `useDisplay().ssr` and VVideo's autoplay differ; opt in with `renderComponent(Component, { vuetify: { ssr: true } })`. Assert on translation keys, since `$t` returns the key (and `$d` the format name followed by the ISO date).
- Mock at the composable boundary: `vi.mock('~/composables/utils/useApiCall')` in composable specs, the page composable in component specs. Grant permissions with `grantPermissions(...routeNames)` from `tests/utils/grantPermissions.ts`.
- Keep the render result whole (`const view = renderComponent(...)`, then `view.emitted()`): destructuring its methods fails the `unbound-method` lint rule.
- Vuetify in jsdom: closed dialogs stay in the DOM hidden, so assert `not.toBeVisible()`; a `VBtn` with `to` renders a link only with a router installed (`createRouter` + `createMemoryHistory`); Vuetify components in render-function slots of a spec need an explicit import from `vuetify/components`, since auto-import covers `.vue` files only.
