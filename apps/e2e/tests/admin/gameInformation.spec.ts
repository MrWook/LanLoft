import { expect, test } from '@playwright/test'
import { removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface GameInformationEntry {
  slug: string
  name: string
}

let name: string

test.beforeEach(() => {
  name = uniqueName('game-information')
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<GameInformationEntry>(
    request,
    '/gaming/game-information?language=de',
    (game) => game.name === name,
    (game) => `/gaming/game-information/${game.slug}?language=de`,
  )
})

test('admin creates game information, edits its content and deletes it again', async ({
  page,
}) => {
  const content = page.getByTestId('layout-content')
  await page.goto('/gaming/gameInformation')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.games.dialog.name).fill(name)
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await content.getByText(name, { exact: true }).click()

  // new entries start with the name as their heading
  await expect(page).toHaveURL(`/gaming/gameInformation/${name}`)
  await expect(content.getByRole('heading', { name })).toBeVisible()

  const addedText = `Installation notes from ${name}`
  const editor = page.getByTestId('template-markdown-update')
  await editor.getByRole('textbox').fill(`# ${name}\n\n${addedText}`)
  await editor.getByRole('button', { name: de.form.save }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await page.reload()
  await expect(
    content.getByText(addedText, { exact: true }).first(),
  ).toBeVisible()

  await page.getByTestId('button-back').click()
  await content
    .getByTestId('layout-widget')
    .filter({ hasText: name })
    .getByTestId('button-delete')
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(content.getByText(name, { exact: true })).toBeHidden()
})
