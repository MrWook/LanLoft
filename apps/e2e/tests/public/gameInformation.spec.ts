import { expect, test } from '@playwright/test'
import { apiUrl } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface GameInformationEntry {
  slug: string
  name: string
}

test('opening a game from the list shows its information read-only', async ({
  page,
  request,
}) => {
  const response = await request.get(apiUrl('/gaming/game-information'), {
    params: { language: 'de' },
  })
  const [game] = (await response.json()) as GameInformationEntry[]
  test.skip(!game, 'the environment has no game information')

  await page.goto('/gaming/gameInformation')
  await waitForHydration(page)
  await page
    .getByTestId('layout-content')
    .getByText(game.name, { exact: true })
    .click()

  await expect(page).toHaveURL(`/gaming/gameInformation/${game.slug}`)
  await expect(page).toHaveTitle(new RegExp(game.name))
  await expect(page.getByTestId('template-markdown-update')).toBeHidden()

  await page.getByTestId('button-back').click()

  await expect(page).toHaveURL('/gaming/gameInformation')
})

test('an unknown game shows the not found page', async ({ page }) => {
  const response = await page.goto('/gaming/gameInformation/e2e-unknown-game')

  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: de.errorPage.notFound.title }),
  ).toBeVisible()
})
