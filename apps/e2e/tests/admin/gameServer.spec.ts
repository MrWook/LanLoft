import { expect, test, type Page } from '@playwright/test'
import { apiUrl, removeLeftovers } from '../../support/api'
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
const gamedigId = 'counterstrike2'
// The home page shows the first servers only, see pages/index.vue
const previewedServers = 4
let ip: string
// The cards of the servers only, the delete confirmation names the address as well
const serverCards = (page: Page) =>
  page.getByTestId('layout-widget-grid').getByTestId('layout-widget')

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

test('admin adds a custom game server, changes its port and deletes it again', async ({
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
  const server = serverCards(page).filter({ hasText: `${ip}:27015` })
  await expect(server.getByTestId('widget-header-text')).toHaveText(game)

  await server.getByTestId('copy-to-clipboard').click()
  await expect(page.getByTestId('toast')).toContainText(
    de.pages.gaming.server.messages.copiedToClipboard,
  )

  await server.getByTestId('button-edit').click()
  await expect(dialog.getByLabel(labels.ip)).toHaveValue(ip)
  await dialog.getByLabel(labels.port).fill('27016')
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(server).toBeHidden()
  const editedServer = serverCards(page).filter({ hasText: `${ip}:27016` })
  await expect(editedServer.getByTestId('widget-header-text')).toHaveText(game)

  await editedServer.getByTestId('button-delete').click()
  // the confirmation names the server, so the right one is deleted
  await expect(page.getByRole('dialog')).toContainText(`${game} (${ip}:27016)`)
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(editedServer).toBeHidden()
})

test('the home page previews the first game servers and links to all of them', async ({
  page,
  request,
}) => {
  // one server more than the preview shows, all on the address of this test
  const ports = Array.from({ length: previewedServers + 1 }, (_, index) =>
    String(27015 + index),
  )
  for (const port of ports) {
    const response = await request.post(apiUrl('/gaming/game-server'), {
      data: { gamedigId, ip, port, customServer: true },
    })
    expect(response.status()).toBe(200)
  }

  await page.goto('/')
  await waitForHydration(page)
  const preview = page.getByTestId('home-server')

  await expect(preview.getByTestId('layout-widget')).toHaveCount(
    previewedServers,
  )

  await preview.getByRole('link', { name: de.showMore }).click()

  await expect(page).toHaveURL('/gaming/server')
  for (const port of ports) {
    await expect(
      page.getByTestId('layout-widget').filter({ hasText: `${ip}:${port}` }),
    ).toBeVisible()
  }
})

// A polled server gets its first status event from the next poll, which marks an unreachable address as offline. The
// backend polls every 30 s (GAME_SERVER_POLL_INTERVAL_MS) and gives up on an address after 10 s.
const firstPollMs = 30_000 + 15_000

test('a polled server shows its status history once it was polled', async ({
  page,
  request,
}) => {
  test.setTimeout(firstPollMs + 30_000)
  // no server answers on the address of this test, so the poll records it as offline
  const response = await request.post(apiUrl('/gaming/game-server'), {
    data: { gamedigId, ip, port: '27015', customServer: false },
  })
  expect(response.status()).toBe(200)
  const server = serverCards(page).filter({ hasText: `${ip}:27015` })

  // the page loads the history once the server has a status, so it is reloaded until the poll ran
  await expect(async () => {
    await page.goto('/gaming/server')
    await waitForHydration(page)
    await expect(server.getByTestId('server-history')).toBeVisible()
  }).toPass({ timeout: firstPollMs })

  await expect(server.getByTestId('server-status')).toHaveAccessibleName(
    de.pages.gaming.server.info.offline,
  )
  await expect(
    server.getByTestId('server-history-segment').first(),
  ).toBeVisible()
})
