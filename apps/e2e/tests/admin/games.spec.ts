import { expect, type Page, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

const labels = de.pages.gamesAdmin
// Seeded games, the list is paged: the searched game is not on the first page, the others are
const searchedGame = 'Keep Talking and Nobody Explodes'
const firstPageGame = '7 Days to Die'
// can be merged, one only has a GameDig id and the other only an ETI id
const gamedigOnlyGame = 'Abiotic Factor'
const etiOnlyGame = '8-Bit Armies'

const cell = (page: Page, name: string) =>
  page.getByRole('cell', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/admin/games')
  await waitForHydration(page)
})

test('the games page is labeled as the games list', async ({ page }) => {
  await expect(
    page.getByRole('heading', { name: labels.header, exact: true }),
  ).toBeVisible()
  for (const column of Object.values(labels.table)) {
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
    ).toBeVisible()
  }
})

test('searching the games list narrows it down until the search is removed', async ({
  page,
}) => {
  await expect(cell(page, firstPageGame)).toBeVisible()
  await expect(cell(page, searchedGame)).toBeHidden()

  // the filter fields are in a collapsed panel
  await page.getByTestId('table-filter-accordion').click()
  await page.getByLabel(labels.search).fill('Keep Talking')

  await expect(cell(page, searchedGame)).toBeVisible()
  await expect(cell(page, firstPageGame)).toBeHidden()

  // the active search is shown as a chip in the panel title
  await page.getByTestId('chip-remove-search').getByRole('button').click()

  await expect(cell(page, firstPageGame)).toBeVisible()
  await expect(cell(page, searchedGame)).toBeHidden()
})

test('merging two games asks for confirmation with what the merge does', async ({
  page,
}) => {
  let isMergeSent = false
  page.on('request', (request) => {
    if (request.url().endsWith('/api/admin/games/merge')) {
      isMergeSent = true
    }
  })

  // the action bar explains the checkboxes before anything is selected
  const mergeButton = page.getByRole('button', { name: labels.merge.action })
  await expect(page.getByText(labels.mergeHint, { exact: true })).toBeVisible()
  await expect(mergeButton).toBeDisabled()

  for (const game of [gamedigOnlyGame, etiOnlyGame]) {
    await page
      .getByRole('row')
      .filter({ has: cell(page, game) })
      .getByRole('checkbox')
      .check()
  }
  await expect(
    page.getByText(labels.selected.replace('{count}', '2'), { exact: true }),
  ).toBeVisible()
  await mergeButton.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(labels.merge.title)
  await expect(dialog).toContainText(gamedigOnlyGame)
  await expect(dialog).toContainText(etiOnlyGame)
  await expect(dialog).not.toContainText(de.dialog.confirm.text)
  await expect(
    dialog.getByRole('button', { name: labels.merge.action }),
  ).toBeVisible()

  // cancelled, the seeded games are used by other tests
  await dialog.getByRole('button', { name: de.form.cancel }).click()

  await expect(dialog).toBeHidden()
  await expect(cell(page, etiOnlyGame)).toBeVisible()
  expect(isMergeSent).toBe(false)
})
