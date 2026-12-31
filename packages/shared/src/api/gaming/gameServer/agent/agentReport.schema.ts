import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  GAME_SERVER_PLAYERS_MAX_ITEMS,
  gameServerPlayerTypebox,
} from '../listGameServer.schema'
import {
  GAME_SERVER_GAMEDIG_ID_MAX_LENGTH,
  GAME_SERVER_IP_MAX_LENGTH,
  gameServerPortTypebox,
} from '../createGameServer.schema'

export const agentReportBodySchema = Type.Object({
  results: Type.Array(
    Type.Object({
      serverId: Type.Integer(),
      // the address the agent queried, so a result of a server edited since its list was fetched can be told apart
      // bounded like the columns and the agent's own query (queryGameServer), so an agent that sends more is
      // refused before the route compares or stores anything; name and map stay open, the route cuts them to the
      // column, so a long one of an agent that cut nothing is still stored
      gamedigId: Type.String({ maxLength: GAME_SERVER_GAMEDIG_ID_MAX_LENGTH }),
      ip: Type.String({ maxLength: GAME_SERVER_IP_MAX_LENGTH }),
      port: gameServerPortTypebox,
      online: Type.Boolean(),
      name: Type.String(),
      map: Type.String(),
      maxPlayers: Type.Integer({ minimum: 0 }),
      players: Type.Array(gameServerPlayerTypebox, {
        maxItems: GAME_SERVER_PLAYERS_MAX_ITEMS,
      }),
      bots: Type.Array(gameServerPlayerTypebox, {
        maxItems: GAME_SERVER_PLAYERS_MAX_ITEMS,
      }),
    }),
    { maxItems: 500 },
  ),
})
export type AgentReportBody = Static<typeof agentReportBodySchema>
