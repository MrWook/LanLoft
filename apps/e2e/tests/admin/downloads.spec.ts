import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { widgetByTitle } from '../../support/vuetify'
import { required } from '../../support/required'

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
  // the file is a few bytes, shown as e.g. "38 B"
  await expect(link).toContainText(`${Buffer.byteLength(fileContent)} B`)
  // the backend computed the checksum of the stored file, nobody typed it
  await expect(
    download.getByTestId('download-checksum').locator('code'),
  ).toHaveText(createHash('sha256').update(fileContent).digest('hex'))
  const fileUrl = required(
    await link.getAttribute('href'),
    'the link of the file',
  )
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

test('admin adds a link download with size and checksum that opens the link', async ({
  page,
  request,
}) => {
  const url = `https://example.com/${name}.zip`
  const checksum = 'ab'.repeat(32)
  await page.goto('/general/downloads')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.downloads.dialog.name).fill(name)
  await dialog
    .getByRole('button', { name: de.pages.downloads.dialog.sourceLink })
    .click()
  await dialog.getByLabel(de.pages.downloads.dialog.url).fill(url)
  // 1.5 GiB
  await dialog.getByLabel(de.pages.downloads.dialog.size).fill('1610612736')
  // typed in upper case, stored in lower case
  await dialog
    .getByLabel(de.pages.downloads.dialog.checksum)
    .fill(checksum.toUpperCase())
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
  const link = download.getByTestId('download-link')
  // the page links through LanLoft, which counts the fetch and redirects to the stored link
  const goPattern = /\/api\/general\/downloads\/\d+\/go$/
  await expect(link).toHaveAttribute('href', goPattern)
  await expect(link).not.toHaveAttribute('download')
  await expect(link).toContainText('1,5 GiB')
  await expect(download.getByTestId('download-image-link')).toHaveAttribute(
    'href',
    goPattern,
  )
  const goUrl = required(await link.getAttribute('href'), 'the link to open')
  const redirect = await request.get(goUrl, { maxRedirects: 0 })
  expect(redirect.status()).toBe(302)
  expect(redirect.headers().location).toBe(url)
  await expect(download.getByTestId('download-checksum')).toContainText(
    checksum,
  )

  await download.getByTestId('checksum-copy').click()
  await expect(page.getByTestId('toast')).toContainText(de.copiedToClipboard)
})

test('admin adds a network share whose path is shown to copy', async ({
  page,
}) => {
  const share = `\\\\lan-nas\\games\\${name}`
  await page.goto('/general/downloads')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.downloads.dialog.name).fill(name)
  await dialog
    .getByRole('button', { name: de.pages.downloads.dialog.sourceLink })
    .click()
  await dialog.getByLabel(de.pages.downloads.dialog.url).fill(share)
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
  // a browser cannot open a share, so there is no link to it
  await expect(download.getByTestId('download-link')).toHaveCount(0)
  await expect(download.getByTestId('download-image-link')).toHaveCount(0)
  await expect(download.getByTestId('download-checksum')).toHaveCount(0)
  await expect(download.getByTestId('download-path')).toHaveText(share)

  await download.getByTestId('download-copy').click()
  await expect(page.getByTestId('toast')).toContainText(de.copiedToClipboard)

  await download.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(download).toBeHidden()
})

test('admin cannot add a javascript link', async ({ page }) => {
  await page.goto('/general/downloads')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.downloads.dialog.name).fill(name)
  await dialog
    .getByRole('button', { name: de.pages.downloads.dialog.sourceLink })
    .click()
  await dialog
    .getByLabel(de.pages.downloads.dialog.url)
    .fill('javascript:alert(1)')
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(dialog).toContainText(
    de.pages.downloads.dialog.urlInvalid.replace(
      '{example}',
      String.raw`\\server\share`,
    ),
  )
  await expect(dialog).toBeVisible()
})
