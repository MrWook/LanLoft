import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface SettingsEntry {
  settings: { name: string }
  menu: string[]
}

const getSettings = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/admin/settings'))
  expect(response.status()).toBe(200)
  return (await response.json()) as SettingsEntry
}

const saveName = async (page: Page, name: string) => {
  await page.goto('/admin/settings')
  await waitForHydration(page)
  await page.getByLabel(de.pages.settings.name, { exact: true }).fill(name)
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

  await saveName(page, name)
  await page.reload()
  await expect(header).toContainText(name)

  await saveName(page, original.settings.name)
  await page.reload()
  await expect(header).toContainText(original.settings.name)
  const saved = await getSettings(request)
  expect(saved.menu.toSorted()).toEqual(original.menu.toSorted())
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
