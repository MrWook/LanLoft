import { expect, test } from '@playwright/test'
import { removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { widgetByTitle } from '../../support/vuetify'

interface DownloadEntry {
  id: number
  name: string
}

// 1x1 pixel PNG, the image input only accepts images
const previewImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

let name: string

test.beforeEach(() => {
  name = uniqueName('download')
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<DownloadEntry>(
    request,
    '/general/downloads',
    (download) => download.name === name,
    (download) => `/general/downloads/${download.id}`,
  )
})

test('admin uploads a download that can be fetched and deletes it again', async ({
  page,
  request,
}) => {
  const fileName = `${name}.txt`
  const fileContent = `uploaded by ${name}`
  const description = `description of ${name}`
  await page.goto('/general/downloads')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.downloads.dialog.name).fill(name)
  await dialog
    .getByLabel(de.pages.downloads.dialog.description)
    .fill(description)
  await dialog
    .getByLabel(de.pages.downloads.dialog.file, { exact: true })
    .setInputFiles({
      name: fileName,
      mimeType: 'text/plain',
      buffer: Buffer.from(fileContent),
    })
  await dialog
    .getByLabel(de.pages.downloads.dialog.image, { exact: true })
    .setInputFiles({
      name: `${name}.png`,
      mimeType: 'image/png',
      buffer: previewImage,
    })
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const download = widgetByTitle(page, name)
  await expect(download.getByTestId('download-description')).toHaveText(
    description,
  )
  const link = download.getByTestId('download-link')
  await expect(link).toHaveAttribute('download', fileName)
  // the file is a few bytes, which German shows as e.g. "38 Byte"
  await expect(link).toContainText(`${Buffer.byteLength(fileContent)} Byte`)
  const fileUrl = (await link.getAttribute('href'))!
  const file = await request.get(fileUrl)
  expect(await file.text()).toBe(fileContent)

  await download.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(download).toBeHidden()
  // deleting removes the stored file as well
  expect((await request.get(fileUrl)).status()).toBe(404)
})
