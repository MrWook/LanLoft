import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { agentServersPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/agent/agentServers.schema'
import GameServersRepository from '../../../../db/repository/GameServers'
import { agentTokenPreHandler } from './helper/checkAgentToken'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the game servers the poll agent has to query',
    tags: ['GameServers'],
    response: {
      200: agentServersPayloadSchema,
      401: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/servers',
    {
      schema,
      preHandler: agentTokenPreHandler(fastify),
      config: {
        isPermissionNeeded: false,
        name: 'gameServerAgentServers',
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async () => {
      const servers = await new GameServersRepository(
        fastify.db,
      ).findAllWithInfo()

      // a custom server is never polled, and a simulated one is fed by the simulation
      return servers
        .filter(
          (entry) =>
            !entry.gameServers.customServer && !entry.gameServers.isSimulated,
        )
        .map((entry) => ({
          id: entry.gameServers.id,
          gamedigId: entry.gameServers.gamedigId,
          ip: entry.gameServers.ip,
          port: entry.gameServers.port,
        }))
    },
  )
}

export default routes
