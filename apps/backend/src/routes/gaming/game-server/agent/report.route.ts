import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentReportBodySchema } from '@repo/shared/src/api/gaming/gameServer/agent/agentReport.schema'
import { toColumnLength } from '@repo/shared/src/gameServers/queryGameServer'
import GameServersRepository from '../../../../db/repository/GameServers'
import {
  isSameAddress,
  type ServerWithInfo,
} from '../../../../helper/GamedigGameServerPoll'
import { agentTokenPreHandler, sentAgentToken } from './helper/checkAgentToken'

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

      // A server listed twice would be stored twice at once, so the last result of each server wins.
      const latestResults = new Map(
        request.body.results.map((result) => [result.serverId, result]),
      )

      // A server deleted since the agent fetched its list has no row to store into, and a custom or simulated one is
      // never polled. One edited since then was queried at its old address, which says nothing about the new one, so
      // its result waits for the next round.
      const skippedIds: number[] = []
      const results = [...latestResults.values()].flatMap((result) => {
        const server = serversById.get(result.serverId)
        if (
          !server ||
          server.gameServers.customServer ||
          server.gameServers.isSimulated ||
          !isSameAddress(server.gameServers, result)
        ) {
          skippedIds.push(result.serverId)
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

      // Right after an edit this is the agent's old list, but a server skipped round after round means the agent never
      // gets the current one, while its heartbeat keeps it looking healthy.
      if (skippedIds.length > 0) {
        request.log.info(
          { serverIds: skippedIds },
          'Skipped results of game servers that were deleted, made custom or moved',
        )
      }

      // the preHandler let only a request with the token through
      const isStored = await fastify.gameServerPoll.receiveReport(
        results,
        sentAgentToken(request) ?? '',
      )
      if (!isStored) {
        throw fastify.customErrors.agentTokenInvalid()
      }
      return reply.code(204).send()
    },
  )
}

export default routes
