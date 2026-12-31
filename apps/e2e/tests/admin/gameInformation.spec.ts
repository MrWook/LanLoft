// the pasted image is built in the browser
/// <reference lib="dom" />
import { type APIRequestContext, expect, test } from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface GameInformationEntry {
  slug: string
  name: string
}

// 1x1 pixel PNG
const pastedImage =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

let name: string
let uploadedFileId: number | undefined

const createGameInformation = async (request: APIRequestContext) => {
  const response = await request.post(apiUrl('/gaming/game-information'), {
    data: { name, language: 'de' },
  })
  expect(response.status()).toBe(200)
}

test.beforeEach(() => {
  name = uniqueName('game-information')
  uploadedFileId = undefined
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<GameInformationEntry>(
    request,
    '/gaming/game-information?language=de',
    (game) => game.name.startsWith(name),
    (game) => `/gaming/game-information/${game.slug}?language=de`,
  )
  if (uploadedFileId !== undefined) {
    await request.delete(apiUrl(`/files/${uploadedFileId}`))
  }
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
  await waitForHydration(page)
  await expect(
    content.getByText(addedText, { exact: true }).first(),
  ).toBeVisible()

  await page.getByTestId('button-back').click()
  await content
    .getByTestId('layout-widget-list-entry')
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

test('renaming game information moves its page to the new name', async ({
  page,
  request,
}) => {
  const renamedName = `${name}-renamed`
  const content = page.getByTestId('layout-content')
  await createGameInformation(request)
  await page.goto('/gaming/gameInformation')
  await waitForHydration(page)

  await content
    .getByTestId('layout-widget-list-entry')
    .filter({ hasText: name })
    .getByTestId('button-edit')
    .click()
  const dialog = page.getByRole('dialog')
  const nameField = dialog.getByLabel(de.pages.games.dialog.name)
  await expect(nameField).toHaveValue(name)
  await nameField.fill(renamedName)
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await content.getByText(renamedName, { exact: true }).click()

  // the slug follows the name
  await expect(page).toHaveURL(`/gaming/gameInformation/${renamedName}`)
  await expect(page).toHaveTitle(new RegExp(renamedName))

  const oldPage = await page.goto(`/gaming/gameInformation/${name}`)
  expect(oldPage?.status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: de.errorPage.notFound.title }),
  ).toBeVisible()
})

test('game information with a name that is already taken is rejected', async ({
  page,
  request,
}) => {
  const content = page.getByTestId('layout-content')
  await createGameInformation(request)
  await page.goto('/gaming/gameInformation')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.games.dialog.name).fill(name)
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.fetch.errors.gameInformationAlreadyExists,
  )
  await expect(dialog).toBeVisible()
  await expect(content.getByText(name, { exact: true })).toHaveCount(1)
})

test('an image pasted into the editor is uploaded and shown in the preview', async ({
  page,
  request,
}) => {
  const fileName = `${name}.png`
  await createGameInformation(request)
  await page.goto(`/gaming/gameInformation/${name}`)
  await waitForHydration(page)
  const uploaded = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/markup/file') &&
      response.request().method() === 'POST',
  )

  const editor = page.getByTestId('template-markdown-update')
  // Playwright has no clipboard API for files, so the paste event is dispatched like the browser would
  await editor.getByRole('textbox').evaluate(
    (textarea, pasted) => {
      const bytes = Uint8Array.from(atob(pasted.image), (char) =>
        char.charCodeAt(0),
      )
      const clipboardData = new DataTransfer()
      clipboardData.items.add(
        new File([bytes], pasted.fileName, { type: 'image/png' }),
      )
      textarea.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      )
    },
    { image: pastedImage, fileName },
  )

  const response = await uploaded
  expect(response.status()).toBe(200)
  uploadedFileId = ((await response.json()) as { fileId: number }).fileId
  // an image is stored under its name with a random suffix
  const storedName = new RegExp(`^${name}-[0-9a-f]+\\.png$`)
  await expect(editor.getByRole('textbox')).toHaveValue(
    new RegExp(`!\\[(${name}-[0-9a-f]+\\.png)\\]\\(.+/\\1\\)`),
  )
  const image = page
    .getByTestId('markdown-view')
    .getByRole('img', { name: storedName })
  await expect(image).toBeVisible()
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
})
