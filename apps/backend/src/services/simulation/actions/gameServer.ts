import GameServersRepository from '../../../db/repository/GameServers'
import { toColumnLength } from '@repo/shared/src/gameServers/queryGameServer'
import type { ServerResult } from '../../../helper/GamedigGameServerPoll'
import { pick, presentAttendees, randomInt } from './helpers'
import type { SimulationAction } from './types'

// How often an online server stops answering, and how often a down one answers again, so the history shows outages
// that end after a few rounds
export const DOWN_CHANCE = 0.015
export const RECOVER_CHANCE = 0.35

const DEFAULT_MAX_PLAYERS = 16
const MAP_CHANGE_CHANCE = 0.1

// The maps of the games the base set picks first (PREFERRED_SIM_GAMES), the others share the fallback
const SIM_MAPS: Readonly<Record<string, readonly string[]>> = {
  counterstrike2: [
    'de_dust2',
    'de_mirage',
    'de_inferno',
    'de_nuke',
    'de_ancient',
  ],
  teamfortress2: [
    'cp_badlands',
    'ctf_2fort',
    'pl_upward',
    'koth_harvest_final',
    'cp_process_final',
  ],
  quake2: ['q2dm1', 'q2dm3', 'q2dm8', 'q2dm2'],
}
// The gamedigIds the base set gives a simulated server first, so those servers show maps that fit their game
export const PREFERRED_SIM_GAMES: readonly string[] = Object.keys(SIM_MAPS)

const SIM_MAPS_FALLBACK: readonly string[] = [
  'arena_one',
  'arena_two',
  'dust_town',
  'harbor',
  'outpost',
]

// The stored players are JSON, and a column that an admin or a past version left malformed counts as empty
const countPlayers = (stored: string | null) => {
  try {
    const parsed: unknown = JSON.parse(stored ?? '[]')
    return Array.isArray(parsed) ? parsed.length : 0
  } catch {
    return 0
  }
}

// Moves the simulated servers up and down and fills them with the attendees who are present. It does not go through
// the routes: the only one that writes the status of a server is the agent's report, which needs the agent token and
// would switch every real server into agent mode.
const gameServer: SimulationAction = {
  name: 'gameServer',
  weight: 7,
  async run(context) {
    const rows = await new GameServersRepository(
      context.fastify.db,
    ).findAllWithInfo()
    const servers = rows.filter((row) => row.gameServers.isSimulated)
    if (servers.length === 0) {
      return 'skipped'
    }
    const attendees = await presentAttendees(context)
    const names = attendees.map((user) => user.nickname ?? user.username)

    const results = servers.map((server, index): ServerResult => {
      const previous = server.gameServerInfo
      const maxPlayers = previous?.maxPlayers ?? DEFAULT_MAX_PLAYERS
      // a server without info counts as online
      const wasOnline = previous?.online ?? true
      const isOnline = wasOnline
        ? context.random() >= DOWN_CHANCE
        : context.random() < RECOVER_CHANCE
      const name = toColumnLength(`${server.games.name} #${String(index + 1)}`)

      if (!isOnline) {
        return {
          server,
          info: {
            serverId: server.gameServers.id,
            online: false,
            name: previous?.name ?? name,
            map: previous?.map ?? '',
            maxPlayers,
            players: '[]',
            bots: '[]',
          },
        }
      }

      const maps = SIM_MAPS[server.gameServers.gamedigId] ?? SIM_MAPS_FALLBACK
      const isChangingMap =
        !previous?.map || context.random() < MAP_CHANGE_CHANCE
      const map = isChangingMap
        ? (pick(context.random, [...maps]) ?? '')
        : previous.map
      const previousCount = previous?.online
        ? countPlayers(previous.players)
        : 0
      const wanted = previousCount + randomInt(context.random, -2, 2)
      const count = Math.max(0, Math.min(wanted, maxPlayers, names.length))
      const players: { name: string }[] = []
      const free = [...names]
      while (players.length < count) {
        const [chosen] = free.splice(
          Math.floor(context.random() * free.length),
          1,
        )
        players.push({ name: chosen })
      }
      return {
        server,
        info: {
          serverId: server.gameServers.id,
          online: true,
          name,
          map: toColumnLength(map),
          maxPlayers,
          players: JSON.stringify(players),
          bots: '[]',
        },
      }
    })

    await context.fastify.gameServerPoll.receiveSimulated(results)
    return 'done'
  },
}

export default gameServer
