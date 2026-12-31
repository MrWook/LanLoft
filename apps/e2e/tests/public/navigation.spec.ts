import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

// Pages that are enabled in the default menu seed and need no permission
const publicPages = [
  '/general/rules',
  '/general/faq',
  '/general/downloads',
  '/general/poll',
  '/general/seating',
  '/gaming/gameInformation',
  '/gaming/server',
  '/gaming/playing',
  '/gaming/timetable',
  '/gaming/tournaments',
  '/gaming/gameSearch',
  '/gaming/livestream',
]

test('home page renders the layout', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByTestId('layout-header')).toBeVisible()
  await expect(page.getByTestId('layout-content')).toBeVisible()
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
})

test('sidebar navigates to the rules page', async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)

  const sidebar = page.getByTestId('layout-sidebar')
  await expect(sidebar).toBeVisible()
  await sidebar.getByText(de.menu.general.rules, { exact: true }).click()

  await expect(page).toHaveURL('/general/rules')
})

test('sidebar navigates to the tournaments page', async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)

  await page
    .getByTestId('layout-sidebar')
    .getByText(de.menu.gaming.tournaments, { exact: true })
    .click()

  await expect(page).toHaveURL('/gaming/tournaments')
  // the page's own title is its only h1, the sections of the home page it comes from carry h2 titles
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    de.menu.gaming.tournaments,
  )
})

for (const path of publicPages) {
  test(`public page ${path} loads`, async ({ page }) => {
    const response = await page.goto(path)

    expect(response?.status()).toBeLessThan(400)
    await expect(page).toHaveURL(path)
    await expect(page.getByTestId('layout-content')).toBeVisible()
  })
}

test('an unknown page shows the not found page with a link home', async ({
  page,
}) => {
  const response = await page.goto('/e2e-unknown-page')

  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: de.errorPage.notFound.title }),
  ).toBeVisible()

  await waitForHydration(page)
  await page
    .getByTestId('layout-content')
    .getByRole('link', { name: de.errorPage.toHome })
    .click()

  await expect(page).toHaveURL('/')
})

test('anonymous visitors get the access denied page with a login on admin pages', async ({
  page,
}) => {
  const response = await page.goto('/admin/users')

  expect(response?.status()).toBe(403)
  await expect(page).toHaveURL('/admin/users')
  await expect(
    page.getByRole('heading', { name: de.errorPage.accessDenied.title }),
  ).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()

  await waitForHydration(page)
  await page.getByTestId('error-page-login').click()

  await expect(page.getByLabel(de.login.username)).toBeVisible()
})

test('anonymous visitors are redirected from the profile to home', async ({
  page,
}) => {
  await page.goto('/profile')

  await expect(page).toHaveURL('/')
  await expect(page.getByLabel(de.pages.profile.currentPassword)).toBeHidden()
})
