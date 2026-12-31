import path from 'node:path'

// The visual regression tests start their own backend and frontend (playwright.visual.config.ts),
// on ports next to the ones of `bun run dev` so both can run at the same time.
export const visual = {
  apiUrl: 'http://localhost:6111',
  apiPort: 6111,
  baseUrl: 'http://localhost:6110',
  frontendPort: 6110,
  adminUsername: 'admin',
  // set on the seeded admin of the throwaway database, see apps/backend/tests/visual/seedExampleData.ts
  adminPassword: 'visual-admin',
  // the admin's card in apps/backend/tests/visual/seedExampleData.ts, which the counter's screenshots scan
  adminCardUid: '04A22B1C',
  // the clock of browser and frontend server, during the seeded LAN party (2019-11-21 to 2019-11-24)
  fixedTime: '2019-11-22T14:00:00+01:00',
  timezone: 'Europe/Berlin',
}

export const VISUAL_ADMIN_STORAGE_STATE = path.join(
  __dirname,
  '../.auth/visual-admin.json',
)
