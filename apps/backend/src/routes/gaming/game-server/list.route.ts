import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Player } from 'gamedig'
import { listGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'

const stateRank = (online: boolean | null) => {
  if (online === null) {
    return 1
  }
  return online ? 0 : 2
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List game servers',
    tags: ['GameServers'],
    response: {
      200: listGameServerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'gameServerList' } },
    async () => {
      const gameServersRepository = new GameServersRepository(fastify.db)
      const servers = await gameServersRepository.findAllWithInfo()

      const { isAgentOffline } = fastify.gameServerPoll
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
              // unknown until its first poll, always for a custom server, which is never polled, and for every server
              // while the agent does not report, since the stored state is stale then; a simulated server is fed by
              // the simulation, so its stored state stays current
              online:
                entry.gameServers.customServer ||
                (isAgentOffline && !entry.gameServers.isSimulated)
                  ? null
                  : (entry.gameServerInfo?.online ?? null),
              serverName: entry.gameServerInfo?.name ?? null,
              map: entry.gameServerInfo?.map ?? null,
              maxPlayers: entry.gameServerInfo?.maxPlayers ?? null,
              players: entry.gameServerInfo?.players
                ? (JSON.parse(entry.gameServerInfo.players) as Player[])
                : [],
              bots: entry.gameServerInfo?.bots
                ? (JSON.parse(entry.gameServerInfo.bots) as Player[])
                : [],
              agentOffline: isAgentOffline,
              socketAddress: entry.gameServers.port
                ? `${entry.gameServers.ip}:${entry.gameServers.port}`
                : entry.gameServers.ip,
            },
          }
        })
        // The ones that answer first, the fullest on top, then the ones of unknown state, which may well be up, and
        // last the ones that don't answer
        .sort((a, b) => {
          const rank = stateRank(a.info.online) - stateRank(b.info.online)
          if (rank !== 0 || !a.info.online) {
            return rank
          }
          return b.info.players.length - a.info.players.length
        })

      return apiResponseGameServers
    },
  )
}

export default routes
