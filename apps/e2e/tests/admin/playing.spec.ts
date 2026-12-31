import { expect, test } from '@playwright/test'
import { apiUrl } from '../../support/api'
import { etiMachine, reportPlaying } from '../../support/eti'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { widgetByTitle } from '../../support/vuetify'

// Deleting removes every player of a game, so this game is used by no other test
const game = { etiId: 'ktane', name: 'Keep Talking and Nobody Explodes' }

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
  await playedGame.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(playedGame).toBeHidden()
  const response = await request.get(apiUrl('/gaming/playing/games'))
  const playedGames = (await response.json()) as { etiGameId: string }[]
  expect(playedGames.map((entry) => entry.etiGameId)).not.toContain(game.etiId)
})
