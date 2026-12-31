import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { Player } from 'gamedig'
import GameServersRepository from '../../../db/repository/GameServers'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const playerTypeBox = Type.Object({
    name: Type.Optional(Type.String()),
    raw: Type.Optional(Type.Record(Type.String(), Type.String())),
    ping: Type.Optional(Type.Number()),
    score: Type.Optional(Type.Number()),
    team: Type.Optional(Type.String()),
    address: Type.Optional(Type.String()),
  })
  const responseTypeBox = Type.Object({
    id: Type.Number(),
    gameName: Type.String(),
    ip: Type.String(),
    port: Type.String(),
    customServer: Type.Boolean(),
    info: Type.Object({
      serverName: Type.Optional(Type.String()),
      map: Type.Optional(Type.String()),
      maxPlayers: Type.Optional(Type.Number()),
      players: playerTypeBox,
      bots: playerTypeBox,
      socketAddress: Type.Optional(Type.String()),
    }),
  })
  const schema = {
    description: 'List game servers',
    tags: ['GameServers'],
    response: {
      200: Type.Array(responseTypeBox),
      404: { $ref: 'HttpError' },
    },
  }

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
            gameName: entry.gameServers.gameName,
            ip: entry.gameServers.ip,
            port: entry.gameServers.port,
            customServer: entry.gameServers.customServer,
            info: {
              serverName: entry.gameServerInfo?.name,
              map: entry.gameServerInfo?.map,
              maxPlayers: entry.gameServerInfo?.maxPlayers,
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

      console.log(apiResponseGameServers)
      return apiResponseGameServers
    },
  )
}

export default routes
