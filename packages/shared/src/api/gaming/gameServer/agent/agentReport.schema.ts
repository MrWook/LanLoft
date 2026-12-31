import { Type, type Static } from '@fastify/type-provider-typebox'
import { gameServerPlayerTypebox } from '../listGameServer.schema'

export const agentReportBodySchema = Type.Object({
  results: Type.Array(
    Type.Object({
      serverId: Type.Integer(),
      // the address the agent queried, so a result of a server edited since its list was fetched can be told apart
      gamedigId: Type.String(),
      ip: Type.String(),
      port: Type.String(),
      online: Type.Boolean(),
      name: Type.String(),
      map: Type.String(),
      maxPlayers: Type.Integer({ minimum: 0 }),
      players: Type.Array(gameServerPlayerTypebox),
      bots: Type.Array(gameServerPlayerTypebox),
    }),
    { maxItems: 500 },
  ),
})
export type AgentReportBody = Static<typeof agentReportBodySchema>
