import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  runAll,
  uniqueName,
} from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { pollCard } from '../../support/poll'

interface GameInformationEntry {
  slug: string
  name: string
}

interface PollEntry {
  id: number
  title: string
}

interface UserEntry {
  id: number
  username: string
}

const OFFLINE_CACHE = 'pages-offline'
// the static /offline.html has its two languages built in, the e2e browser speaks German
const offlinePageTitle = 'Du bist offline'

let adminRequest: APIRequestContext
let base: string

test.beforeEach(async () => {
  base = uniqueName('offline')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  const pollsResponse = await adminRequest.get(apiUrl('/general/poll'))
  const { polls } = (await pollsResponse.json()) as { polls: PollEntry[] }
  await runAll(
    async () => {
      for (const poll of polls.filter((entry) =>
        entry.title.startsWith(base),
      )) {
        await adminRequest.delete(apiUrl(`/general/poll/${poll.id}`))
      }
    },
    () =>
      removeLeftovers<UserEntry>(
        adminRequest,
        '/admin/users',
        (user) => user.username.startsWith(base),
        (user) => `/admin/users/${user.id}`,
      ),
    () => adminRequest.dispose(),
  )
})

// The worker of the dev server precaches only `/`, so it has no offline page, and it caches no module of the app,
// whose URLs carry a query; the offline pages work only against a production build (`docker compose up`).
const skipWithoutOfflinePage = async (page: Page) => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  const hasOfflinePage = await page.evaluate(async () =>
    Boolean(await caches.match('/offline.html')),
  )
  test.skip(
    !hasOfflinePage,
    'the service worker precaches no offline page, as the one of the dev server',
  )
}

// Visits the page twice: the worker controls the page only from the second navigation on, and answers (and caches)
// that one. Resolves once the cache holds the page.
const visitAndCache = async (page: Page, path: string) => {
  await page.goto(path)
  await waitForHydration(page)
  await skipWithoutOfflinePage(page)
  await page.goto(path)
  await waitForHydration(page)
  await page.waitForFunction(
    async ({ cacheName, pathname }) => {
      const cache = await caches.open(cacheName)
      const requests = await cache.keys()
      return requests.some(
        (request) => new URL(request.url).pathname === pathname,
      )
    },
    { cacheName: OFFLINE_CACHE, pathname: path },
  )
}

const hasCachedPages = (page: Page) =>
  page.evaluate(
    (cacheName) => caches.keys().then((names) => names.includes(cacheName)),
    OFFLINE_CACHE,
  )

test('opens the timetable offline after a visit', async ({ page, context }) => {
  await visitAndCache(page, '/gaming/timetable')

  await context.setOffline(true)
  await page.goto('/gaming/timetable')
  await waitForHydration(page)

  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await expect(page.getByTestId('layout-content')).toBeVisible()
})

test('opens a game guide offline', async ({ page, context, request }) => {
  const response = await request.get(apiUrl('/gaming/game-information'), {
    params: { language: 'de' },
  })
  const [game] = (await response.json()) as GameInformationEntry[]
  test.skip(!game, 'the environment has no game information')
  const path = `/gaming/gameInformation/${game.slug}`

  await visitAndCache(page, path)

  await context.setOffline(true)
  await page.goto(path)
  await waitForHydration(page)

  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await expect(page).toHaveTitle(new RegExp(game.name))
})

test('disables the vote of the poll offline', async ({ browser }) => {
  const title = `${base}-poll`
  const response = await adminRequest.post(apiUrl('/general/poll'), {
    data: {
      title,
      description: 'created by e2e',
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      multiSelect: false,
      items: ['Quake', 'Unreal'],
    },
  })
  expect(response.status()).toBe(200)
  const { context, attendee } = await loginAsAttendee(
    browser,
    adminRequest,
    '/general/poll',
    `${base}-voter`,
  )

  try {
    const card = pollCard(attendee, title)
    await card.getByLabel('Unreal').check()
    await expect(card.getByTestId('poll-vote')).toBeEnabled()

    await context.setOffline(true)

    await expect(attendee.getByTestId('offline-banner')).toBeVisible()
    await expect(card.getByTestId('poll-vote')).toBeDisabled()
  } finally {
    await context.close()
  }
})

test('shows the offline page for another path', async ({ page, context }) => {
  // a page of the menu that the worker doesn't cache
  await page.goto('/gaming/tournaments')
  await waitForHydration(page)
  await skipWithoutOfflinePage(page)

  await context.setOffline(true)
  await page.goto('/gaming/tournaments').catch(() => undefined)

  await expect(
    page.getByRole('heading', { name: offlinePageTitle }),
  ).toBeVisible()
})

test('clears the cached pages at the logout', async ({ browser }) => {
  const { context, attendee } = await loginAsAttendee(
    browser,
    adminRequest,
    '/general/rules',
    `${base}-leaver`,
  )

  try {
    await visitAndCache(attendee, '/general/rules')
    expect(await hasCachedPages(attendee)).toBe(true)

    await attendee.getByRole('button', { name: de.login.logout }).click()
    await expect(
      attendee.getByRole('button', { name: de.login.login, exact: true }),
    ).toBeVisible()

    await expect.poll(() => hasCachedPages(attendee)).toBe(false)
    await context.setOffline(true)
    await attendee.goto('/general/rules').catch(() => undefined)
    await expect(
      attendee.getByRole('heading', { name: offlinePageTitle }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})
