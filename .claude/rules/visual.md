---
paths:
  - "apps/e2e/visual/**"
  - "apps/e2e/playwright.visual.config.ts"
  - "apps/backend/tests/visual/**"
---

# Visual regression (`apps/e2e/visual`)

```
yarn test:visual                     # compare every page against the committed screenshots
yarn test:visual --update-snapshots  # accept intended changes as the new screenshots (run from apps/e2e)
yarn report:visual                   # open the last HTML report (reports/visual/html)
```

Unlike the e2e suite, `playwright.visual.config.ts` starts the app itself, next to a running `yarn dev` (Docker must be running): the backend from `apps/backend/tests/visual/startVisualServer.ts` on :3100 with a throwaway Testcontainers MariaDB holding the seed plus `seedExampleData.ts`, and a production build of the frontend on :3099 (`nuxt build --envName visual`, built into `.nuxt/visual` and `.output/visual`). Browser and frontend server share a fixed clock, 2019-11-22 14:00 Europe/Berlin (`visual/fixedClock.mts`, `visual/env.ts`).

`visual/pages.spec.ts` takes one full-page desktop screenshot (1350×1200) per page as the admin, including the 404 error page. The sidebar scrolls on its own, so the viewport is as tall as the admin's whole sidebar, and a check there fails once a new menu entry outgrows it: raise the height in `playwright.visual.config.ts` and re-shoot. `visual/dialogs.spec.ts` opens every dialog (add/edit/confirm, feedback, login logged out, the timetable event popup) on its page and screenshots only the dialog card, so a change of the page behind it doesn't touch the dialog baselines. `visual/announcementStrip.spec.ts` screenshots only the strip of a new announcement: the strip shows only announcements posted after the page loaded, so the spec replaces the announcements list in the browser (`page.route`) with the seeded list plus one posted at the list's server time, and the fixed clock keeps its countdown from running. The backend runs on the real clock, by which every seeded poll has ended, so `visual/poll.spec.ts` and the poll dialogs open `/general/poll` through `visual/pollPage.ts`: it rewrites the poll list in the browser to what a backend at the fixed clock would send and opens the page through the sidebar, since a server-rendered page keeps the real list. The baselines are committed in `visual/__screenshots__/darwin/`, the full-page ones in its `pages/` folder, which the README links as the screenshots of the app (pass the name as `['pages', '<name>.png']`). After a UI change, run it and open the `*-actual.png`/`*-diff.png` files under `reports/visual/results` to see what changed. A new page goes into the `pages` list, a new dialog into the `dialogs` list; content they need goes into `seedExampleData.ts` with fixed names, dates and ids, never random ones like `uniqueName()`. To add baselines without touching the existing ones, run with `--update-snapshots=missing`.
