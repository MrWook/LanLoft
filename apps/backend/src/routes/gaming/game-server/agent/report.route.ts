import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentReportBodySchema } from '@repo/shared/src/api/gaming/gameServer/agent/agentReport.schema'
import { toColumnLength } from '@repo/shared/src/gameServers/queryGameServer'
import GameServersRepository from '../../../../db/repository/GameServers'
import type { ServerWithInfo } from '../../../../helper/GamedigGameServerPoll'
import { agentTokenPreHandler } from './helper/checkAgentToken'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Take the results the poll agent queried',
    tags: ['GameServers'],
    body: agentReportBodySchema,
    response: {
      204: { type: 'null' },
      401: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/report',
    {
      schema,
      preHandler: agentTokenPreHandler(fastify),
      config: {
        isPermissionNeeded: false,
        name: 'gameServerAgentReport',
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const servers = await new GameServersRepository(
        fastify.db,
      ).findAllWithInfo()
      const serversById = new Map<number, ServerWithInfo>(
        servers.map((entry) => [entry.gameServers.id, entry]),
      )

      // A server deleted since the agent fetched its list has no row to store into, and a custom one is never polled.
      const results = request.body.results.flatMap((result) => {
        const server = serversById.get(result.serverId)
        if (!server || server.gameServers.customServer) {
          return []
        }
        return [
          {
            server,
            info: {
              serverId: result.serverId,
              online: result.online,
              // the agent is trusted with the token only, so the columns' length is enforced here
              name: toColumnLength(result.name),
              map: toColumnLength(result.map),
              maxPlayers: result.maxPlayers,
              players: JSON.stringify(result.players),
              bots: JSON.stringify(result.bots),
            },
          },
        ]
      })

      await fastify.gameServerPoll.receiveReport(results)
      return reply.code(204).send()
    },
  )
}

export default routes
