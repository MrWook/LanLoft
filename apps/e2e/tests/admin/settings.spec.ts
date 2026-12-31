import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { serveLivestream, waitForPlayback } from '../../support/livestream'
import { waitForHydration } from '../../support/nuxt'

interface SettingsEntry {
  settings: { name: string; livestreamUrl: string; screenPanels: string }
  menu: string[]
}

interface DutyShiftEntry {
  id: number
  title: string
}

interface DutyNowEntry {
  running: { title: string }[]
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

// The select keeps the panels in the order they were clicked, so every chosen panel is taken out first and the wanted
// ones are clicked in their order. Each click waits for the option to change, since a second click before the select
// updated would hit the same option again and choose it once more.
const savePanels = async (page: Page, panels: string[]) => {
  await page.goto('/admin/settings')
  await waitForHydration(page)
  await page
    .getByRole('combobox', { name: de.pages.settings.screenPanels })
    .press('Enter')
  const labels = de.pages.settings.screenPanel as Record<string, string>
  const option = (label: string) =>
    page.getByRole('option').filter({
      has: page.getByText(label, { exact: true }),
    })
  // allInnerTexts does not wait, so the menu has to show every panel before the chosen ones are read
  await expect(page.getByRole('option')).toHaveCount(Object.keys(labels).length)
  const chosen = await page
    .getByRole('option', { selected: true })
    .allInnerTexts()
  for (const label of chosen) {
    await option(label.trim()).click()
    await expect(option(label.trim())).toHaveAttribute('aria-selected', 'false')
  }
  for (const panel of panels) {
    const label = labels[panel] ?? panel
    await option(label).click()
    await expect(option(label)).toHaveAttribute('aria-selected', 'true')
  }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: de.form.save }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
}

// The panels are changed back at the end like the name above. The duty panel is in no default rotation, so the screen
// shows it only after an admin chose it.
test('the big screen shows a running shift once the duty panel is chosen', async ({
  page,
  request,
}) => {
  const original = await getSettings(request)
  const title = uniqueName('screen-duty')
  const hour = 60 * 60 * 1000
  const now = Date.now()
  try {
    const response = await request.post(apiUrl('/general/duty'), {
      data: {
        title,
        userId: null,
        start: new Date(now - hour).toISOString(),
        end: new Date(now + hour).toISOString(),
        note: '',
      },
    })
    expect(response.status()).toBe(200)
    await savePanels(page, ['duty'])

    await page.goto('/screen')
    await waitForHydration(page)

    // other tests plan running shifts at the same time and the panel lists the first few only, so the shift of this
    // test is looked for in the answer the panel shows
    await expect(page.getByTestId('screen-duty-running').first()).toBeVisible()
    const dutyNow = await request.get(apiUrl('/general/duty/now'))
    expect(dutyNow.status()).toBe(200)
    const { running } = (await dutyNow.json()) as DutyNowEntry
    expect(running.map((shift) => shift.title)).toContain(title)
  } finally {
    await savePanels(
      page,
      original.settings.screenPanels.split(',').filter(Boolean),
    )
    await removeLeftovers<DutyShiftEntry>(
      request,
      '/general/duty',
      (shift) => shift.title === title,
      (shift) => `/general/duty/${shift.id}`,
      (body) => (body as { shifts: DutyShiftEntry[] }).shifts,
    )
  }
  const saved = await getSettings(request)
  expect(saved.settings.screenPanels).toBe(original.settings.screenPanels)
})

test('admin exports the database as an SQL dump', async ({ page }) => {
  await page.goto('/admin/settings?tab=maintenance')
  await waitForHydration(page)
  const download = page.waitForEvent('download')

  await page
    .getByRole('button', { name: de.pages.settings.maintenance.exportDatabase })
    .click()

  const dump = await download
  expect(dump.suggestedFilename()).toMatch(/^lanloft-\d{4}-\d{2}-\d{2}\.sql$/)
  const content = fs.readFileSync(await dump.path(), 'utf8')
  expect(content).toContain('CREATE TABLE `settings`')
})
