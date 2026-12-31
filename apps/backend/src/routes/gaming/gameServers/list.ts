import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { Player } from 'gamedig'
import GameServersRepository from '../../../db/repository/GameServers'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const playerTypeBox = Type.Object({
    name: Type.Optional(Type.String()),
    raw: Type.Record(Type.String(), Type.String()),
    ping: Type.Optional(Type.Number()),
    score: Type.Optional(Type.Number()),
    team: Type.Optional(Type.String()),
    address: Type.Optional(Type.String()),
  })
  const schema = {
    description: 'List game servers',
    tags: ['GameServers'],
    response: {
      200: Type.Object({
        id: Type.Number(),
        serverName: Type.String(),
        ip: Type.String(),
        port: Type.String(),
        customServer: Type.Boolean(),
        info: Type.Object({
          gameName: Type.String(),
          map: Type.String(),
          maxPlayers: Type.Number(),
          players: playerTypeBox,
          bots: playerTypeBox,
          socketAddress: Type.String(),
        }),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/game-server',
    { schema, config: { isPermissionNeeded: false, name: 'gameServerList' } },
    async () => {
      const gameServersRepository = new GameServersRepository(fastify.db)
      const gameServers = await gameServersRepository.findAll()

      const apiResponseGameServers = gameServers
        .map((entry) => {
          return {
            id: entry.id,
            gameName: entry.gameName,
            ip: entry.ip,
            port: entry.port,
            customServer: entry.customServer,
            info: {
              serverName: entry.serverName,
              map: entry.map,
              maxPlayers: entry.maxPlayers,
              players: entry.players
                ? (JSON.parse(entry.players) as Player[])
                : [],
              bots: entry.bots ? (JSON.parse(entry.bots) as Player[]) : [],
              socketAddress: entry.port
                ? `${entry.ip}:${entry.port}`
                : entry.ip,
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
