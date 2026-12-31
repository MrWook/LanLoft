import { createHash } from 'node:crypto'
import GamesRepository from '../../../db/repository/Games'
import { pick, presentAttendees, send } from './helpers'
import type { SimulationAction } from './types'

// How often a report ends the game instead of starting one, so the playing list also shows players leaving a game
const STOP_CHANCE = 0.25

// A machine of its own for every user that stays the same across reports, so ETI sees one player per machine
const machineOf = (username: string) => {
  const hash = createHash('sha1').update(username).digest('hex')
  const macaddr1 = (hash.slice(0, 12).match(/../g) ?? []).join(':')
  return {
    macaddr1,
    board_manufacturer: 'SimBoard',
    baseboard: `SB-${hash.slice(12, 16)}`,
    system_product_name: 'Simulated PC',
    bios_release: '1.0',
    cpu: `SimCPU ${hash.slice(16, 20)}`,
    windows_edition: 'Windows 11 Pro',
    hostname: username,
  }
}

// An attendee's ETI client reports the game they play, or that they stopped playing
const playGame: SimulationAction = {
  name: 'playGame',
  weight: 10,
  async run(context) {
    const player = pick(context.random, await presentAttendees(context))
    if (!player) {
      return 'skipped'
    }
    const games = await new GamesRepository(context.fastify.db).findAll()
    const etiIds = games.flatMap((game) => (game.etiId ? [game.etiId] : []))
    const isStopping = context.random() < STOP_CHANCE
    const game = isStopping ? undefined : pick(context.random, etiIds)

    return await send(context, player, {
      method: 'GET',
      url: '/api/gaming/playing/eti',
      query: {
        ...machineOf(player.username),
        player_name: player.nickname ?? player.username,
        current_game: game ?? '',
      },
    })
  },
}

export default playGame
