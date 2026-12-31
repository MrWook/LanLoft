---
paths:
  - "apps/e2e/{tests,support}/**"
  - "apps/e2e/playwright.config.ts"
  - "apps/e2e/.env.example"
---

# E2E (`apps/e2e`)

```
bun run install:browsers  # one-time: playwright install chromium
bun run test:e2e          # playwright test
bun run test:e2e:ui       # Playwright UI mode
bun run report            # open the last HTML report (reports/html)
```

The suite never starts the app (no `webServer` in `playwright.config.ts`): start frontend, backend and DB first (`bun run dev` or `docker compose up -d`). The offline tests (`tests/public/offline.spec.ts`) skip against `bun run dev`, whose service worker precaches no `/offline.html`; they run against the production build of the compose setup. Target and credentials come from `E2E_BASE_URL`, `E2E_API_URL`, `E2E_ADMIN_USERNAME`, `E2E_ADMIN_PASSWORD`, read in `support/env.ts` from the shell or `apps/e2e/.env` (template: `.env.example`); `E2E_ADMIN_PASSWORD` has no default.

Projects: `setup` (`tests/auth.setup.ts`) logs in via the API once and stores the cookie in `.auth/admin.json`; `public` (`tests/public`) runs logged out; `admin` (`tests/admin`) reuses the stored admin session; `announcements` (`tests/announcements`) runs after `public` and `admin`, since its strip covers every open page; add a test that posts an announcement to `tests/announcements/announcements.spec.ts`, whose serial mode keeps the strips of its tests from covering each other's pages. Put new specs in the folder matching the session they need. Take UI labels from `support/i18n.ts` (the frontend's `de.json`) instead of hardcoding German strings (the seed starts a party in English, so `tests/auth.setup.ts` sets the `language` setting to `de`), and call `waitForHydration(page)` from `support/nuxt.ts` after `page.goto` before clicking anything, since clicks on SSR markup before hydration are lost.

The suite writes to a shared environment and runs fully parallel: name everything a test creates with `uniqueName()` and delete it in `afterEach` via `removeLeftovers()` (`support/api.ts`), whose `entriesOf` picks the entries of a list route that answers with more than them (e.g. `/admin/permission-groups`). Pick Vuetify select options with `selectOption`/`typeOption` (`support/vuetify.ts`), report ETI playing data with `support/eti.ts`, and count the chimes of the announcement sound with `countTones`/`chimesOf` (`support/sound.ts`). `loginAsAttendee` (`support/attendee.ts`) creates a user of the `user` group, or of the group named by its last argument, through the admin request and logs it in through the page in a browser context of its own; the test passes the username in, closes the context, and deletes the user in `afterEach` with `removeLeftovers()` on `/admin/users`. `support/tournaments.ts` sets a tournament up through the API (`createTournament`, `setTournamentStatus`, `addGuestTeam`, `signUpSolo`, `startTournament`) and finds it on the page (`tournamentCard`, `tournamentMatch`, `matchTeamRow`). `support/gameSearch.ts` posts and joins a game search as whoever its request is logged in as (`createGameSearch`, `joinGameSearch`) and finds it on the page by its note (`gameSearchCard`); a user holds one open or running search at most, so a test posts as its own attendees, never as the admin.
