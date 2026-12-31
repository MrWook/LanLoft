import { type APIRequestContext, expect } from '@playwright/test'
import { apiUrl } from './api'

// The backend identifies a machine by a hash over its hardware fields, so a fixed id per test keeps reporting the
// same machine and reruns update its player and session instead of adding new ones
export const etiMachine = (id: string) => ({
  macaddr1: `e2e-${id}`,
  board_manufacturer: 'e2e',
  baseboard: 'e2e',
  system_product_name: 'e2e',
  bios_release: 'e2e',
  cpu: 'e2e',
  windows_edition: 'e2e',
  player_name: `e2e-${id}`,
})

export type EtiMachine = ReturnType<typeof etiMachine>

// Reports like the ETI client on an attendee's machine; without a game the machine is no longer listed as playing
export const reportPlaying = async (
  request: APIRequestContext,
  machine: EtiMachine,
  etiGameId = '',
) => {
  const response = await request.get(apiUrl('/gaming/playing/eti'), {
    params: { ...machine, current_game: etiGameId },
  })
  expect(response.status()).toBe(200)
}

export interface PlayedGame {
  etiGameId: string
  playerAmount: number
  players: { id: number; name: string; userId: number | null }[]
}

// The games of the playing page with their players, as everyone sees them
export const playedGames = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/gaming/playing/games'))
  expect(response.status()).toBe(200)
  return (await response.json()) as PlayedGame[]
}

// The id of the player a machine reported, found by the name it shows on the game it plays. The link routes take the id,
// which the backend gives a machine when it first reports.
export const playerIdOf = async (
  request: APIRequestContext,
  etiGameId: string,
  name: string,
) => {
  const games = await playedGames(request)
  const player = games
    .find((game) => game.etiGameId === etiGameId)
    ?.players.find((entry) => entry.name === name)
  if (!player) {
    throw new Error(`No player "${name}" plays "${etiGameId}"`)
  }
  return player.id
}
