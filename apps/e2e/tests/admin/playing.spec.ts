import { expect, test } from '@playwright/test'
import { apiUrl } from '../../support/api'
import { etiMachine, reportPlaying } from '../../support/eti'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { widgetByTitle } from '../../support/vuetify'

// Deleting removes every player of a game, so this game is used by no other test
const game = { etiId: 'ktane', name: 'Keep Talking and Nobody Explodes' }
// removing a machine keeps the other players of its game, so it has a game of its own as well
const machineGame = { etiId: 'armagetron', name: 'Armagetron Advanced' }

test('admin removes a game from the currently played games', async ({
  page,
  request,
}) => {
  const machine = etiMachine('playing-removed')
  await reportPlaying(request, machine, game.etiId)
  await page.goto('/gaming/playing')
  await waitForHydration(page)

  const playedGame = widgetByTitle(page, game.name)
  await expect(
    playedGame.getByText(machine.player_name, { exact: true }),
  ).toBeVisible()
  await playedGame.getByTestId('playing-end-sessions').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.pages.gaming.playing.endSessions })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(playedGame).toBeHidden()
  const response = await request.get(apiUrl('/gaming/playing/games'))
  const playedGames = (await response.json()) as { etiGameId: string }[]
  expect(playedGames.map((entry) => entry.etiGameId)).not.toContain(game.etiId)
})

test('admin removes one machine and keeps the other players of its game', async ({
  page,
  request,
}) => {
  const removed = etiMachine('playing-machine-removed')
  const kept = etiMachine('playing-machine-kept')
  await reportPlaying(request, removed, machineGame.etiId)
  await reportPlaying(request, kept, machineGame.etiId)
  await page.goto('/gaming/playing')
  await waitForHydration(page)

  const playedGame = widgetByTitle(page, machineGame.name)
  await playedGame
    .getByRole('button', {
      name: de.pages.gaming.playing.endSessionOf.replace(
        '{name}',
        removed.player_name,
      ),
    })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.pages.gaming.playing.endSession })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(
    playedGame.getByText(removed.player_name, { exact: true }),
  ).toBeHidden()
  await expect(
    playedGame.getByText(kept.player_name, { exact: true }),
  ).toBeVisible()
  const response = await request.get(apiUrl('/gaming/playing/games'))
  const playedGames = (await response.json()) as {
    etiGameId: string
    players: { name: string }[]
  }[]
  const players = playedGames
    .find((entry) => entry.etiGameId === machineGame.etiId)
    ?.players.map((player) => player.name)
  expect(players).toContain(kept.player_name)
  expect(players).not.toContain(removed.player_name)

  await reportPlaying(request, kept)
})
