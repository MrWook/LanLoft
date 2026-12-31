import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { serveLivestream, waitForPlayback } from '../../support/livestream'
import { waitForHydration } from '../../support/nuxt'

interface SettingsEntry {
  settings: { name: string; livestreamUrl: string }
  menu: string[]
}

// The form saves every setting at once, so these tests run one after the other: otherwise one would save the setting
// the other just changed back to what it was when its page loaded
test.describe.configure({ mode: 'default' })

const getSettings = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/admin/settings'))
  expect(response.status()).toBe(200)
  return (await response.json()) as SettingsEntry
}

const saveSetting = async (page: Page, label: string, value: string) => {
  await page.goto('/admin/settings')
  await waitForHydration(page)
  await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: de.form.save }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
}

// The settings are shared by every visitor, so the name is changed back at the end. That goes through the page
// as well: the API takes the menu as ids, which only the frontend knows.
test('admin renames the LAN party without changing the menu', async ({
  page,
  request,
}) => {
  const original = await getSettings(request)
  const name = uniqueName('lan-party')
  const header = page.getByTestId('layout-header')

  await saveSetting(page, de.pages.settings.name, name)
  await page.reload()
  await expect(header).toContainText(name)

  await saveSetting(page, de.pages.settings.name, original.settings.name)
  await page.reload()
  await expect(header).toContainText(original.settings.name)
  const saved = await getSettings(request)
  expect(saved.menu.toSorted()).toEqual(original.menu.toSorted())
})

// The setting is changed back at the end like the name above
test('admin sets the livestream, which the livestream page plays', async ({
  page,
  request,
}) => {
  const original = await getSettings(request)
  // a host that never resolves, the stream comes from serveLivestream
  const streamUrl = `http://stream.invalid/${uniqueName('livestream')}.flv`
  await serveLivestream(page, streamUrl)
  const player = page.getByTestId('livestream-player')
  const offline = player.getByText(de.pages.livestream.offline)

  await saveSetting(page, de.pages.settings.livestreamUrl, streamUrl)
  await page.goto('/gaming/livestream')
  await waitForHydration(page)
  await player.click()
  await waitForPlayback(page, 1)
  // the clip ends like a stream that was stopped
  await expect(offline).toBeVisible()
  await player.getByRole('button', { name: de.pages.livestream.retry }).click()
  await expect(offline).toBeHidden()
  await waitForPlayback(page, 1)

  await saveSetting(
    page,
    de.pages.settings.livestreamUrl,
    original.settings.livestreamUrl,
  )
  const saved = await getSettings(request)
  expect(saved.settings.livestreamUrl).toBe(original.settings.livestreamUrl)
})

test('admin exports the database as an SQL dump', async ({ page }) => {
  await page.goto('/admin/settings')
  await waitForHydration(page)
  const download = page.waitForEvent('download')

  await page
    .getByRole('button', { name: de.pages.settings.exportDatabase })
    .click()

  const dump = await download
  expect(dump.suggestedFilename()).toBe('dump.sql')
  const content = fs.readFileSync(await dump.path(), 'utf8')
  expect(content).toContain('CREATE TABLE `settings`')
})
