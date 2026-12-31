import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { offerCard, scanCard } from '../support/orders'
import { visual } from './env'
import en from './i18n'
import { loadLazyImages } from './lazyImages'
import { routeServerHistory } from './serverHistory'
import { routeServerTime } from './serverTime'
import { required } from '../support/required'

// the strips of the polled game servers 1 to 3, which load in the browser
const waitForServerHistory = async (page: Page) => {
  await expect(page.getByTestId('server-history')).toHaveCount(3)
}

// Every page as the admin sees it, i.e. with all add/edit/delete controls.
// The content is the seed plus apps/backend/tests/visual/seedExampleData.ts.
const pages: {
  name: string
  path: string
  // an element of the content the browser loads, not of the frame the server renders before it
  readyTestId?: string
  // what the admin does on the page before the screenshot
  prepare?: (page: Page) => Promise<void>
}[] = [
  { name: 'home', path: '/', prepare: waitForServerHistory },
  { name: 'game-information', path: '/gaming/gameInformation' },
  {
    name: 'game-information-details',
    path: '/gaming/gameInformation/call-of-duty-2',
  },
  { name: 'timetable', path: '/gaming/timetable' },
  { name: 'playing', path: '/gaming/playing' },
  // the day before the fixed clock in the strips, see serverHistory.ts
  { name: 'server', path: '/gaming/server', prepare: waitForServerHistory },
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
  { name: 'tournament-swiss', path: '/gaming/tournaments/8' },
  {
    name: 'tournament-swiss-standings',
    path: '/gaming/tournaments/8?tab=standings',
  },
  { name: 'rules', path: '/general/rules' },
  { name: 'downloads', path: '/general/downloads' },
  { name: 'faq', path: '/general/faq' },
  // the example venue of seedExampleData.ts with four attendees seated
  // the admin holds helpDeskClaim, so the rings of the seeded open requests are drawn once the queue has loaded
  {
    name: 'seating',
    path: '/general/seating',
    prepare: async (page) => {
      await expect(
        page.locator('[data-testid^="seat-mark-"]').first(),
      ).toBeVisible()
    },
  },
  // the attendees of seedExampleData.ts, one with a nickname, clan tag and handles, and the seated ones with a seat link
  {
    name: 'attendees',
    path: '/general/attendees',
    readyTestId: 'attendee-card',
  },
  // the shop of seedExampleData.ts with a sold out item and bundle, and the admin's own orders
  { name: 'orders', path: '/general/orders' },
  // the board of seedExampleData.ts with a post of every kind and the admin's loans; the list loads in the browser
  {
    name: 'board',
    path: '/general/board',
    prepare: async (page) => {
      await expect(page.getByTestId('board-post')).toHaveCount(7)
      await expect(page.getByTestId('board-loans')).toBeVisible()
    },
  },
  // the rota of seedExampleData.ts over two days, with an ended shift and two running at the fixed clock, and two up
  // for grabs, a free one and an offered one, which the admin can take
  {
    name: 'duty',
    path: '/general/duty',
    prepare: async (page) => {
      await expect(page.getByTestId('duty-shift')).toHaveCount(6)
      await expect(page.getByTestId('duty-running-chip')).toHaveCount(2)
      await expect(page.getByTestId('duty-ended-chip')).toHaveCount(1)
      await expect(page.getByTestId('duty-offered-chip')).toHaveCount(2)
    },
  },
  // the help requests of seedExampleData.ts: the admin's two and the three of the queue that are not closed; both lists
  // load in the browser
  {
    name: 'help-desk',
    path: '/general/help-desk',
    prepare: async (page) => {
      await expect(
        page.getByTestId('help-desk-mine').getByTestId('help-desk-ticket'),
      ).toHaveCount(2)
      await expect(
        page.getByTestId('help-desk-queue').getByTestId('help-desk-ticket'),
      ).toHaveCount(3)
    },
  },
  // the live recap of the seeded party and the Hall of Fame with the archived party of seedExampleData.ts
  {
    name: 'recap',
    path: '/general/recap',
    prepare: async (page) => {
      await expect(page.getByTestId('hall-of-fame-party')).toHaveCount(1)
      await expect(page.getByTestId('recap-live')).toBeVisible()
    },
  },
  // the archived party of seedExampleData.ts with its fixed recap
  {
    name: 'recap-party',
    path: '/general/recap/1',
    prepare: async (page) => {
      await expect(page.getByTestId('party-days')).toBeVisible()
    },
  },
  // the open food run of seedExampleData.ts, which the admin ordered from; the list loads in the browser
  {
    name: 'food-runs',
    path: '/general/food-runs',
    readyTestId: 'food-run-card',
  },
  // the sheet of that run for the courier, without the layout; the run loads in the browser
  {
    name: 'food-run-print',
    path: '/general/food-runs/9001/print',
    readyTestId: 'food-run-person',
  },
  { name: 'admin-settings', path: '/admin/settings' },
  {
    name: 'admin-launcher',
    path: '/admin/launcher',
    readyTestId: 'launcher-row',
  },
  { name: 'admin-games', path: '/admin/games' },
  { name: 'admin-users', path: '/admin/users' },
  { name: 'admin-feedback', path: '/admin/feedback' },
  { name: 'admin-permission-groups', path: '/admin/permissionGroups' },
  { name: 'admin-announcements', path: '/admin/announcements' },
  { name: 'admin-seating', path: '/admin/seating' },
  // the entrance desk of seedExampleData.ts: orga paid and checked in, anna paid, the admin neither
  {
    name: 'admin-check-in',
    path: '/admin/check-in',
    // the list loads in the browser, once hydrated
    prepare: async (page) => {
      await expect(page.getByTestId('check-in-entry')).toHaveCount(3)
    },
  },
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
  // the audit log rows of seedExampleData.ts, on the staff scope
  {
    name: 'admin-audit-log',
    path: '/admin/audit-log',
    // the table and the cards both render, only the visible one says the log loaded
    prepare: async (page) => {
      await expect(
        page.locator('[data-testid="audit-log-action"]:visible').first(),
      ).toBeVisible()
    },
  },
  { name: 'profile', path: '/profile', readyTestId: 'profile-card' },
  {
    name: 'profile-account',
    path: '/profile?tab=account',
    readyTestId: 'profile-password',
  },
  {
    name: 'profile-notifications',
    path: '/profile?tab=notifications',
    readyTestId: 'profile-notifications',
  },
  // the error page, shown for every page that does not exist
  { name: 'error-not-found', path: '/visual-unknown-page' },
]

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
  await routeServerHistory(page)
})

// The drawer scrolls on its own, so whatever of the sidebar is below the viewport is missing from every screenshot.
// A phone shows no sidebar next to the page, only the drawer of the next test.
test('the whole sidebar fits into the viewport', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the sidebar is a drawer on a phone')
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

// On a phone the sidebar is a drawer over the page, opened from the app bar
test('the menu drawer looks as before', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the sidebar is in every desktop screenshot')
  await page.goto('/')
  await waitForHydration(page)
  await page.getByTestId('drawer-icon').click()
  await expect(page.getByTestId('layout-sidebar')).toBeInViewport()

  await expect(page).toHaveScreenshot(['pages', 'menu.png'])
})

for (const { name, path, readyTestId, prepare } of pages) {
  test(`the ${name} page looks as before`, async ({ page }) => {
    await page.goto(path)
    await waitForHydration(page)
    if (readyTestId) {
      // a list shows many, the first one says it loaded
      await expect(page.getByTestId(readyTestId).first()).toBeVisible()
    }
    await prepare?.(page)
    await loadLazyImages(page)

    await expect(page).toHaveScreenshot(['pages', `${name}.png`], {
      fullPage: true,
    })
  })
}

// The card of the profile where a player orders and hides the sections of the home page
test('the home layout card of the profile looks as before', async ({
  page,
}) => {
  await page.goto('/profile?tab=home')
  await waitForHydration(page)
  const card = page.getByTestId('profile-home-layout')
  await expect(card).toBeVisible()
  await expect(card.getByTestId('home-section-faq-toggle')).toBeVisible()

  await expect(card).toHaveScreenshot(['pages', 'profile-home-layout.png'])
})

// The group of the general settings where the organizers set the default order of the home sections: from its heading
// to the reset button, cut out of the full page by the boxes of both
test('the home sections group of the settings looks as before', async ({
  page,
}) => {
  await page.goto('/admin/settings')
  await waitForHydration(page)
  const heading = page.getByTestId('settings-group-home')
  await expect(heading).toBeVisible()
  const reset = page.getByRole('button', {
    name: en.pages.settings.homeSectionsReset,
  })
  await expect(reset).toBeVisible()
  const clip = await page.evaluate(
    ([headingTestId, resetLabel]) => {
      const headingBox = document
        .querySelector(`[data-testid="${headingTestId}"]`)
        ?.getBoundingClientRect()
      const resetBox = Array.from(document.querySelectorAll('button'))
        .find((button) => button.textContent.trim() === resetLabel)
        ?.getBoundingClientRect()
      if (!headingBox || !resetBox) {
        throw new Error('the group is not on the page')
      }
      return {
        x: headingBox.left + window.scrollX,
        y: headingBox.top + window.scrollY,
        width: headingBox.width,
        height: resetBox.bottom - headingBox.top,
      }
    },
    ['settings-group-home', en.pages.settings.homeSectionsReset],
  )

  await expect(page).toHaveScreenshot(['pages', 'admin-settings-home.png'], {
    fullPage: true,
    clip,
  })
})

// The public screen of the hall, on its now and next panel: the running and the next event of seedExampleData.ts. It
// runs on a TV, so the desktop shot is a 1080p one rather than the tall admin viewport, which left it mostly empty; the
// phone keeps its own viewport.
test('the screen page looks as before', async ({ page, isMobile }) => {
  if (!isMobile) {
    await page.setViewportSize({ width: 1920, height: 1080 })
  }
  const { synced } = await routeServerTime(page)
  await page.goto('/screen')
  await waitForHydration(page)
  await synced
  await expect(page.getByTestId('screen-now').first()).toBeVisible()

  await expect(page).toHaveScreenshot(['pages', 'screen.png'])
})

// The image at the top of the README: the first screen of the home page, which a full-page shot is far too tall for
test('the home page for the README looks as before', async ({
  page,
  isMobile,
  viewport,
}) => {
  test.skip(isMobile, 'the README shows the desktop')
  await page.setViewportSize({
    width: required(viewport, 'the viewport').width,
    height: 1070,
  })
  await page.goto('/')
  await waitForHydration(page)
  await waitForServerHistory(page)
  await loadLazyImages(page)

  await expect(page).toHaveScreenshot(['readme', 'home.png'])
})

// The full-page shots never scroll, so this one guards the sticky count and search of the entrance desk: in a viewport
// too short for the list, scrolled to the end, they stay below the app bar over the cards.
test('the check-in desk keeps its count and search in view while scrolling', async ({
  page,
  viewport,
}) => {
  await page.setViewportSize({
    width: required(viewport, 'the viewport').width,
    height: 420,
  })
  await page.goto('/admin/check-in')
  await waitForHydration(page)
  await expect(page.getByTestId('check-in-entry')).toHaveCount(3)

  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
  })
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)
  await expect(page.getByTestId('check-in-count')).toBeInViewport()

  await expect(page).toHaveScreenshot('admin-check-in-scrolled.png')
})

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
