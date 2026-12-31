import { expect, test } from '@playwright/test'
import { removeLeftovers } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { typeOption } from '../../support/vuetify'

interface GameServerEntry {
  id: number
  ip: string
}

const { dialog: labels } = de.pages.gaming.server
// A seeded game with a GameDig id, only those can get a server
const game = 'Counter-Strike 2'
let ip: string

test.beforeEach(() => {
  // the address identifies the server of this test on the shared server list
  const randomOctet = () => Math.floor(Math.random() * 254) + 1
  ip = `10.${randomOctet()}.${randomOctet()}.${randomOctet()}`
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<GameServerEntry>(
    request,
    '/gaming/game-server',
    (server) => server.ip === ip,
    (server) => `/gaming/game-server/${server.id}`,
  )
})

test('admin adds a custom game server and deletes it again', async ({
  page,
}) => {
  await page.goto('/gaming/server')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await typeOption(dialog.getByRole('combobox', { name: labels.game }), game)
  await dialog.getByLabel(labels.ip).fill(ip)
  await dialog.getByLabel(labels.port).fill('27015')
  // custom servers are not polled through GameDig, so the test doesn't depend on a reachable server
  await dialog.getByLabel(labels.customServer).check()
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const server = page
    .getByTestId('layout-widget')
    .filter({ hasText: `${ip}:27015` })
  await expect(server.getByTestId('widget-header-text')).toHaveText(game)

  await server.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(server).toBeHidden()
})
