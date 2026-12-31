import { expect, test } from '@playwright/test'
import { apiUrl } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface SimulationStatus {
  available: boolean
  running: boolean
}

// The setting is off in the default environment. These tests check that state, so they step aside when someone
// switched the simulation on by hand.
test.beforeEach(async ({ request }) => {
  const response = await request.get(apiUrl('/admin/simulation/'))
  const status = (await response.json()) as SimulationStatus
  test.skip(status.available, 'the simulation was switched on by hand')
})

test('the status says the simulation is off and idle', async ({ request }) => {
  const response = await request.get(apiUrl('/admin/simulation/'))
  expect(response.status()).toBe(200)
  const status = (await response.json()) as SimulationStatus
  expect(status.available).toBe(false)
  expect(status.running).toBe(false)
})

test('the simulation refuses to start while it is off', async ({ request }) => {
  const response = await request.post(apiUrl('/admin/simulation/start'))
  expect(response.status()).toBe(403)
  expect(((await response.json()) as { code: string }).code).toBe(
    'simulationUnavailable',
  )
})

test('the settings page shows no simulation tab while it is off', async ({
  page,
}) => {
  const status = page.waitForResponse(
    (response) =>
      response.url().includes('/admin/simulation/') &&
      response.request().method() === 'GET',
  )
  // a link to the simulation tab opens no tab until the status arrived, so the general tab opening proves the page
  // applied it and the checks below can't pass before
  await page.goto('/admin/settings?tab=simulation')
  await waitForHydration(page)
  await status
  await expect(page.getByTestId('settings-tab-general')).toHaveAttribute(
    'aria-selected',
    'true',
  )

  await expect(page.getByTestId('settings-tab-simulation')).toHaveCount(0)
  await expect(page.getByTestId('settings-simulation')).toHaveCount(0)
  await expect(page.getByText(de.pages.settings.simulation.header)).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('button', { name: de.pages.settings.simulation.start }),
  ).toHaveCount(0)
})
