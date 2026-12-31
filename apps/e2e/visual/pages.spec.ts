import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { offerCard, scanCard } from '../support/orders'
import { visual } from './env'

// Every page as the admin sees it, i.e. with all add/edit/delete controls.
// The content is the seed plus apps/backend/tests/visual/seedExampleData.ts.
const pages: {
  name: string
  path: string
  readyTestId?: string
  // what the admin does on the page before the screenshot
  prepare?: (page: Page) => Promise<void>
}[] = [
  { name: 'home', path: '/' },
  { name: 'game-information', path: '/gaming/gameInformation' },
  {
    name: 'game-information-details',
    path: '/gaming/gameInformation/call-of-duty-2',
  },
  { name: 'timetable', path: '/gaming/timetable' },
  { name: 'playing', path: '/gaming/playing' },
  { name: 'server', path: '/gaming/server' },
  // the game searches of seedExampleData.ts: two open ones, one of them full, and a running one
  { name: 'game-search', path: '/gaming/gameSearch' },
  // the player before the viewer pressed play, so no stream is needed
  { name: 'livestream', path: '/gaming/livestream' },
  // the tournaments of seedExampleData.ts, a running one opens on its matches
  { name: 'tournaments', path: '/gaming/tournaments' },
  { name: 'tournament-bracket', path: '/gaming/tournaments/1' },
  { name: 'tournament-double-elimination', path: '/gaming/tournaments/2' },
  { name: 'tournament-groups', path: '/gaming/tournaments/3' },
  { name: 'tournament-round-robin', path: '/gaming/tournaments/4' },
  { name: 'tournament-ffa', path: '/gaming/tournaments/5' },
  { name: 'tournament-overview', path: '/gaming/tournaments/6' },
  { name: 'tournament-teams', path: '/gaming/tournaments/6?tab=teams' },
  { name: 'tournament-standings', path: '/gaming/tournaments/7?tab=standings' },
  { name: 'rules', path: '/general/rules' },
  { name: 'downloads', path: '/general/downloads' },
  { name: 'faq', path: '/general/faq' },
  // the example venue of seedExampleData.ts with four attendees seated
  { name: 'seating', path: '/general/seating' },
  // the shop of seedExampleData.ts with a sold out item and bundle, and the admin's own orders
  { name: 'orders', path: '/general/orders' },
  { name: 'admin-settings', path: '/admin/settings' },
  { name: 'admin-games', path: '/admin/games' },
  { name: 'admin-users', path: '/admin/users' },
  { name: 'admin-feedback', path: '/admin/feedback' },
  { name: 'admin-permission-groups', path: '/admin/permissionGroups' },
  { name: 'admin-announcements', path: '/admin/announcements' },
  { name: 'admin-seating', path: '/admin/seating' },
  // the counter's queue: the open orders of seedExampleData.ts, one of them locked
  { name: 'admin-orders', path: '/admin/orders' },
  // the counter after the admin's card was scanned, with a Club-Mate in the sale's cart, which shows a button per
  // payment method
  {
    name: 'admin-orders-counter',
    path: '/admin/orders?tab=counter',
    prepare: async (page) => {
      await scanCard(page, visual.adminCardUid)
      await expect(page.getByTestId('counter-account')).toBeVisible()
      await offerCard(page, 'Club-Mate').getByTestId('order-offer-add').click()
      await expect(
        page.getByTestId('counter-sale').getByTestId('order-cart-row'),
      ).toHaveCount(1)
      // the add button would show as hovered
      await page.mouse.move(0, 0)
    },
  },
  { name: 'admin-orders-items', path: '/admin/orders?tab=items' },
  { name: 'admin-orders-bundles', path: '/admin/orders?tab=bundles' },
  {
    name: 'admin-orders-payment-methods',
    path: '/admin/orders?tab=paymentMethods',
  },
  { name: 'admin-orders-report', path: '/admin/orders?tab=report' },
  // loads its plan in the browser, once hydrated
  {
    name: 'admin-seating-editor',
    path: '/admin/seating/1',
    readyTestId: 'seating-editor-tools',
  },
  // the error page, shown for every page that does not exist
  { name: 'profile', path: '/profile', readyTestId: 'profile-username' },
  { name: 'error-not-found', path: '/visual-unknown-page' },
]

// VImg loads its image only once it is scrolled into view, which the full page screenshot does not do. It notices that
// it is in view only with the next frame, so each one stays in view until then: the last image of a page would
// otherwise be scrolled out again before it noticed, and show up in some screenshots and not in others.
const loadLazyImages = async (page: Page) => {
  for (const image of await page.locator('.v-img').all()) {
    await image.scrollIntoViewIfNeeded()
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        }),
    )
  }
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  )
  await page.evaluate(() => {
    window.scrollTo(0, 0)
  })
}

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

// The drawer scrolls on its own, so whatever of the sidebar is below the viewport is missing from every screenshot
test('the whole sidebar fits into the viewport', async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)

  const menu = page
    .getByTestId('layout-sidebar')
    .locator('.v-navigation-drawer__content')
  const { scrollHeight, clientHeight } = await menu.evaluate((element) => ({
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }))
  expect(
    scrollHeight,
    'the sidebar needs a taller viewport in playwright.visual.config.ts',
  ).toBeLessThanOrEqual(clientHeight)
})

for (const { name, path, readyTestId, prepare } of pages) {
  test(`the ${name} page looks as before`, async ({ page }) => {
    await page.goto(path)
    await waitForHydration(page)
    if (readyTestId) {
      await expect(page.getByTestId(readyTestId)).toBeVisible()
    }
    await prepare?.(page)
    await loadLazyImages(page)

    await expect(page).toHaveScreenshot(['pages', `${name}.png`], {
      fullPage: true,
    })
  })
}

test.describe('logged in as a user whose password the admin chose', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the profile asking for a new password looks as before', async ({
    page,
  }) => {
    // the context shares the session cookie of its request with the page
    const response = await page.request.post(
      `${visual.apiUrl}/api/authenticate/login`,
      { data: { username: 'anna', password: visual.adminPassword } },
    )
    expect(response.ok()).toBe(true)
    await page.goto('/profile')
    await waitForHydration(page)
    await expect(page.getByTestId('profile-must-change-password')).toBeVisible()

    await expect(page).toHaveScreenshot(
      ['pages', 'profile-must-change-password.png'],
      {
        fullPage: true,
      },
    )
  })
})
