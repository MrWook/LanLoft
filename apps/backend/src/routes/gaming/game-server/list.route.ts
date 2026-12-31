import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Player } from 'gamedig'
import { listGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List game servers',
    tags: ['GameServers'],
    response: {
      200: listGameServerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  console.log(JSON.stringify(listGameServerPayloadSchema, null, 2))

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'gameServerList' } },
    async () => {
      const gameServersRepository = new GameServersRepository(fastify.db)
      const servers = await gameServersRepository.findAllWithInfo()

      const apiResponseGameServers = servers
        .map((entry) => {
          return {
            id: entry.gameServers.id,
            gameName: entry.games.name,
            gamedigId: entry.games.gamedigId,
            ip: entry.gameServers.ip,
            port: entry.gameServers.port,
            customServer: entry.gameServers.customServer,
            info: {
              serverName: entry.gameServerInfo?.name ?? null,
              map: entry.gameServerInfo?.map ?? null,
              maxPlayers: entry.gameServerInfo?.maxPlayers ?? null,
              players: entry.gameServerInfo?.players
                ? (JSON.parse(entry.gameServerInfo.players) as Player[])
                : [],
              bots: entry.gameServerInfo?.bots
                ? (JSON.parse(entry.gameServerInfo.bots) as Player[])
                : [],
              socketAddress: entry.gameServers.port
                ? `${entry.gameServers.ip}:${entry.gameServers.port}`
                : entry.gameServers.ip,
            },
          }
        })
        .sort((a, b) => {
          if (!a.info.serverName && b.info.serverName) {
            return 1
          }
          if (a.info.serverName && !b.info.serverName) {
            return -1
          }
          if (!a.info.serverName && !b.info.serverName) {
            return 0
          }
          return b.info.players.length - a.info.players.length
        })

      return apiResponseGameServers
    },
  )
}

export default routes
