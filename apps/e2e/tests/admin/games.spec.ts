import { expect, type Page, test } from '@playwright/test'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface GameEntry {
  name: string
  gamedigId: string | null
  etiId: string | null
}

const labels = de.pages.gamesAdmin
// Seeded games, the list is paged: the searched game is not on the first page, the others are
const searchedGame = 'Keep Talking and Nobody Explodes'
const firstPageGame = '7 Days to Die'
// can be merged, one only has a GameDig id and the other only an ETI id
const gamedigOnlyGame = 'Abiotic Factor'
const etiOnlyGame = '8-Bit Armies'

const cell = (page: Page, name: string) =>
  page.getByRole('cell', { name, exact: true })

const row = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: cell(page, name) })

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

  const search = page.getByRole('textbox', { name: labels.search })
  await search.fill('Keep Talking')

  await expect(cell(page, searchedGame)).toBeVisible()
  await expect(cell(page, firstPageGame)).toBeHidden()

  await search.clear()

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

test('merging two games carries the ids over and lists the merged game', async ({
  page,
  request,
}) => {
  // A merge deletes a seeded game, which the environment can't bring back, so the merge request is stopped here and
  // the list answers as the backend would after it. The merge itself is covered by the route's spec.
  const listResponse = await request.get(apiUrl('/admin/games'))
  expect(listResponse.status()).toBe(200)
  const seeded = (await listResponse.json()) as GameEntry[]
  const target = seeded.find((game) => game.name === gamedigOnlyGame)
  const source = seeded.find((game) => game.name === etiOnlyGame)
  expect(target?.gamedigId).toBeTruthy()
  expect(source?.etiId).toBeTruthy()

  let mergeBody: unknown = null
  await page.route(apiUrl('/admin/games/merge'), async (route) => {
    mergeBody = route.request().postDataJSON()
    await route.fulfill({ json: { success: true, message: 'merged' } })
  })
  // the page fetched its list on the server, so this answers the fetch after the merge
  await page.route(apiUrl('/admin/games'), async (route) => {
    const response = await route.fetch()
    const games = (await response.json()) as GameEntry[]
    await route.fulfill({
      response,
      json: games.flatMap((game) => {
        if (game.name === etiOnlyGame) return []
        if (game.name === gamedigOnlyGame) {
          return [{ ...game, etiId: source?.etiId ?? null }]
        }
        return [game]
      }),
    })
  })

  const search = page.getByRole('textbox', { name: labels.search })
  // the first selected game is the one that stays
  for (const game of [gamedigOnlyGame, etiOnlyGame]) {
    await search.fill(game)
    await row(page, game).getByRole('checkbox').check()
  }
  await search.clear()
  await page.getByRole('button', { name: labels.merge.action }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(
    labels.merge.message
      .replace('{game1}', gamedigOnlyGame)
      .replaceAll('{game2}', etiOnlyGame),
  )
  await dialog.getByRole('button', { name: labels.merge.action }).click()

  await expect(dialog).toBeHidden()
  expect(mergeBody).toEqual({
    targetName: gamedigOnlyGame,
    sourceName: etiOnlyGame,
  })
  // the list is fetched again: the source is gone, the target has both ids, and the selection is cleared
  await search.fill(gamedigOnlyGame)
  await expect(row(page, gamedigOnlyGame).getByRole('cell')).toHaveText([
    '',
    gamedigOnlyGame,
    target?.gamedigId ?? '',
    source?.etiId ?? '',
  ])
  await expect(
    row(page, gamedigOnlyGame).getByRole('checkbox'),
  ).not.toBeChecked()
  await search.fill(etiOnlyGame)
  await expect(cell(page, etiOnlyGame)).toBeHidden()
  await expect(page.getByTestId('games-merge-hint')).toHaveText(
    labels.mergeHint,
  )
})

test('updating the game data reports what was imported and lists the new games', async ({
  page,
}) => {
  // The update downloads the ETI database from GitHub and writes thousands of games, so its answer is made up here
  const newGame = uniqueName('game')
  const { promise: isReleased, resolve: releaseUpdate } =
    Promise.withResolvers<undefined>()
  let isUpdated = false
  await page.route(apiUrl('/admin/games/update-data'), async (route) => {
    await isReleased
    isUpdated = true
    await route.fulfill({
      json: {
        imported: 1,
        skipped: 41,
        errors: [],
        summary: { gamedigEntries: 30, etiEntries: 13, mergedEntries: 1 },
      },
    })
  })
  await page.route(apiUrl('/admin/games'), async (route) => {
    const response = await route.fetch()
    const games = (await response.json()) as GameEntry[]
    await route.fulfill({
      response,
      json: isUpdated
        ? [
            ...games,
            {
              name: newGame,
              gamedigId: `${newGame}-gamedig`,
              etiId: `${newGame}-eti`,
            },
          ]
        : games,
    })
  })

  await page.getByRole('button', { name: labels.updateData.title }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(labels.updateData.description)
  await dialog.getByRole('button', { name: labels.updateData.start }).click()
  // the download takes a while, the dialog says so and can't be canceled meanwhile
  await expect(dialog).toContainText(labels.updateData.loading)
  await expect(
    dialog.getByRole('button', { name: de.form.cancel }),
  ).toBeDisabled()
  releaseUpdate(undefined)

  await expect(dialog.getByRole('alert')).toHaveText(
    labels.updateData.completed,
  )
  for (const [label, value] of [
    [labels.updateData.imported, '1'],
    [labels.updateData.skipped, '41'],
    [labels.updateData.gamedigEntries, '30'],
    [labels.updateData.etiEntries, '13'],
    [labels.updateData.mergedEntries, '1'],
  ]) {
    await expect(dialog).toContainText(`${label}: ${value}`)
  }
  await dialog.getByRole('button', { name: de.form.close }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('textbox', { name: labels.search }).fill(newGame)
  await expect(row(page, newGame).getByRole('cell')).toHaveText([
    '',
    newGame,
    `${newGame}-gamedig`,
    `${newGame}-eti`,
  ])
})

test('a failed update of the game data shows its errors', async ({ page }) => {
  const error = 'Failed to fetch or process external data: offline'
  await page.route(apiUrl('/admin/games/update-data'), (route) =>
    route.fulfill({
      json: {
        imported: 0,
        skipped: 0,
        errors: [error],
        summary: { gamedigEntries: 0, etiEntries: 0, mergedEntries: 0 },
      },
    }),
  )

  await page.getByRole('button', { name: labels.updateData.title }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: labels.updateData.start }).click()
  await expect(dialog.getByRole('alert')).toHaveText([
    labels.updateData.completed,
    labels.updateData.errors,
  ])
  await expect(dialog.getByRole('listitem')).toHaveText([error])
})
