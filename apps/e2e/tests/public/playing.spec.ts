import { expect, test } from '@playwright/test'
import { etiMachine, playedGames, reportPlaying } from '../../support/eti'
import { waitForLiveUpdates } from '../../support/nuxt'
import { widgetByTitle } from '../../support/vuetify'

// Seeded games with an ETI id that nobody plays at a LAN party by accident.
// tests/admin/playing.spec.ts uses another game because deleting there removes every player of that game.
const snakeybus = { etiId: 'snakeybus', name: 'Snakeybus' }
const stickFight = { etiId: 'stickfight', name: 'Stick Fight: The Game' }
const deathRally = { etiId: 'deathrally', name: 'Death Rally' }

test('a machine reporting a game through ETI is listed with its player', async ({
  page,
  request,
}) => {
  const machine = etiMachine('playing-listed')
  await reportPlaying(request, machine, snakeybus.etiId)

  await page.goto('/gaming/playing')

  const game = widgetByTitle(page, snakeybus.name)
  await expect(
    game.getByText(machine.player_name, { exact: true }),
  ).toBeVisible()
  // only users with the deletePlaying permission may clear a game
  await expect(game.getByTestId('playing-end-sessions')).toBeHidden()

  await reportPlaying(request, machine)
})

test('a machine starting a game shows up on the open page without a reload', async ({
  page,
  request,
}) => {
  const machine = etiMachine('playing-live')
  await page.goto('/gaming/playing')
  // connected, so the page doesn't poll and only the pushed update can bring the player in
  await waitForLiveUpdates(page)

  await reportPlaying(request, machine, snakeybus.etiId)

  await expect(
    widgetByTitle(page, snakeybus.name).getByText(machine.player_name, {
      exact: true,
    }),
  ).toBeVisible()

  await reportPlaying(request, machine)
})

test('a machine reporting no game anymore is no longer listed', async ({
  page,
  request,
}) => {
  const machine = etiMachine('playing-stopped')
  await reportPlaying(request, machine, snakeybus.etiId)
  await page.goto('/gaming/playing')
  await expect(
    page.getByText(machine.player_name, { exact: true }),
  ).toBeVisible()

  await reportPlaying(request, machine)
  await page.reload()

  await expect(
    page.getByText(machine.player_name, { exact: true }),
  ).toBeHidden()
})

test('a machine switching games is only listed under the new game', async ({
  page,
  request,
}) => {
  const machine = etiMachine('playing-switched')
  await reportPlaying(request, machine, snakeybus.etiId)
  await reportPlaying(request, machine, stickFight.etiId)

  await page.goto('/gaming/playing')

  await expect(
    widgetByTitle(page, stickFight.name).getByText(machine.player_name, {
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByText(machine.player_name, { exact: true }),
  ).toHaveCount(1)

  await reportPlaying(request, machine)
})

test('the home page lists the games that are being played', async ({
  page,
  request,
}) => {
  // The home page shows only the most played games, and an environment may have more players on others than a test
  // brings, e.g. through the lan-server sync. So Death Rally gets one player more than the most played other game.
  const otherGames = (await playedGames(request)).filter(
    (game) => game.etiGameId !== deathRally.etiId,
  )
  const mostPlayers = Math.max(
    0,
    ...otherGames.map((game) => game.playerAmount),
  )
  const machines = Array.from({ length: mostPlayers + 1 }, (_, index) =>
    etiMachine(`playing-home-${index}`),
  )
  await Promise.all(
    machines.map((machine) =>
      reportPlaying(request, machine, deathRally.etiId),
    ),
  )

  await page.goto('/')

  await expect(
    page
      .getByTestId('layout-content')
      .getByText(deathRally.name, { exact: true }),
  ).toBeVisible()

  await Promise.all(machines.map((machine) => reportPlaying(request, machine)))
})
