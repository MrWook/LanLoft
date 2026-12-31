import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'
import type { LauncherSetting } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

// The list is saved as a whole, so these tests run one after the other: otherwise one would save the list
// the other just changed back to what it was when its page loaded
test.describe.configure({ mode: 'default' })

const getEntries = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/admin/launcher-settings'))
  expect(response.status()).toBe(200)
  return (await response.json()) as LauncherSetting[]
}

// The clients read the file without a session, the request here has one only because it is the page's.
const getLauncherIni = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/launcher.ini'))
  expect(response.status()).toBe(200)
  return await response.text()
}

const openPage = async (page: Page) => {
  await page.goto('/admin/launcher')
  await waitForHydration(page)
  await expect(page.getByTestId('launcher-row').first()).toBeVisible()
}

// The row whose key field holds the key; the fields' values are properties, so no selector can match them.
const rowOf = async (page: Page, key: string): Promise<Locator> => {
  const rows = page.getByTestId('launcher-row')
  const count = await rows.count()
  for (let index = 0; index < count; index++) {
    const row = rows.nth(index)
    const value = await row.getByLabel(de.pages.launcher.key).inputValue()
    if (value === key) {
      return row
    }
  }
  throw new Error(`No row for the key ${key}`)
}

const save = async (page: Page) => {
  await page.getByRole('button', { name: de.form.save }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.pages.launcher.messages.edit.success,
  )
}

let original: LauncherSetting[] = []

test.beforeEach(async ({ request }) => {
  original = await getEntries(request)
})

// The entries are shared by every launcher in the LAN, so the list is put back as it was, also when a test failed
test.afterEach(async ({ request }) => {
  const loaded = await getEntries(request)
  const response = await request.put(apiUrl('/admin/launcher-settings'), {
    data: { settings: original, loaded },
  })
  expect(response.status()).toBe(200)
})

test('admin changes the motd, which the launcher.ini then carries', async ({
  page,
  request,
}) => {
  const motd = uniqueName('motd')

  await openPage(page)
  const row = await rowOf(page, 'motd')
  await row.getByLabel(de.pages.launcher.value).fill(motd)
  await save(page)

  expect(await getLauncherIni(request)).toContain(`motd { ${motd} }\n`)
})

test('admin adds an own entry and removes it again', async ({
  page,
  request,
}) => {
  const value = uniqueName('value')

  await openPage(page)
  await page.getByTestId('launcher-add').click()
  const rows = page.getByTestId('launcher-row')
  const added = rows.last()
  await added.getByLabel(de.pages.launcher.key).fill('my_key')
  await added.getByLabel(de.pages.launcher.value).fill(value)
  await save(page)

  expect(await getLauncherIni(request)).toContain(`my_key { ${value} }\n`)

  await openPage(page)
  const stored = await rowOf(page, 'my_key')
  await stored.getByTestId('launcher-remove').click()
  await save(page)

  expect(await getLauncherIni(request)).not.toContain('my_key')
})

test('a base key has no remove button', async ({ page }) => {
  await openPage(page)

  const row = await rowOf(page, 'lan_title')
  await expect(row.getByTestId('launcher-remove')).toHaveCount(0)
})
