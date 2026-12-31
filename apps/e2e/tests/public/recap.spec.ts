import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

test('the recap shows the Hall of Fame once its list has loaded', async ({
  page,
}) => {
  await page.goto('/general/recap')
  await waitForHydration(page)

  await expect(page.getByTestId('page-header-title')).toHaveText(
    de.pages.recap.header,
  )
  await expect(
    page.getByRole('heading', { name: de.pages.recap.hallOfFame }),
  ).toBeVisible()
  // Archived parties or the empty state, depending on the environment, but never the spinner once the list is in.
  await expect(
    page
      .getByTestId('hall-of-fame-party')
      .or(page.getByTestId('hall-of-fame-empty'))
      .first(),
  ).toBeVisible()
  await expect(page.getByTestId('hall-of-fame-loading')).toBeHidden()
})

test('a recap id that is no number shows the not-found text', async ({
  page,
}) => {
  await page.goto('/general/recap/abc')
  await waitForHydration(page)

  await expect(page.getByText(de.pages.recap.notFound)).toBeVisible()
})
