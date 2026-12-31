import { GameDig } from 'gamedig'
import type { Player, QueryOptions } from 'gamedig'
import { GAME_SERVER_PLAYERS_MAX_ITEMS } from '../api/gaming/gameServer/listGameServer.schema'

// A server that was just started shows up within this time. A query of an unreachable server gives up after
// GameDig's attempt timeout of 10 s, and a poll that still runs skips the next one
export const GAME_SERVER_POLL_INTERVAL_MS = 30_000

// the length of the columns gameServerInfo.name and map; a server's name can be longer (colour codes, a MOTD), and the
// column counts characters, so a pair of surrogates stays together
export const INFO_TEXT_MAX_LENGTH = 191
export const toColumnLength = (value: string) =>
  Array.from(value).slice(0, INFO_TEXT_MAX_LENGTH).join('')

export interface GameServerToQuery {
  id: number
  gamedigId: string
  ip: string
  port: string
}

export interface GameServerQueryResult {
  serverId: number
  online: boolean
  name: string
  map: string
  maxPlayers: number
  players: Player[]
  bots: Player[]
}

export const offlineResult = (serverId: number): GameServerQueryResult => ({
  serverId,
  online: false,
  name: '',
  map: '',
  maxPlayers: 0,
  players: [],
  bots: [],
})

// Never throws: a server that does not answer is an offline result, and the caller decides how loud that is.
export async function queryGameServer(
  server: GameServerToQuery,
  onError?: (error: unknown) => void,
): Promise<GameServerQueryResult> {
  const queryOptions: QueryOptions = {
    type: server.gamedigId,
    host: server.ip,
    // without a port GameDig queries the default port of the game
    port: server.port ? parseInt(server.port, 10) : undefined,
  }
  try {
    const result = await GameDig.query(queryOptions)
    // every answer means the server is up, a server without a name set answers with an empty one
    return {
      serverId: server.id,
      online: true,
      name: toColumnLength(result.name),
      map: toColumnLength(result.map),
      maxPlayers: result.maxplayers,
      players: result.players.slice(0, GAME_SERVER_PLAYERS_MAX_ITEMS),
      bots: result.bots.slice(0, GAME_SERVER_PLAYERS_MAX_ITEMS),
    }
  } catch (error) {
    onError?.(error)
    return offlineResult(server.id)
  }
}
