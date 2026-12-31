import {
  FastifyPluginAsyncTypebox,
  Static,
} from '@fastify/type-provider-typebox'
import {
  gamesListResponseDataType,
  gamesListPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import EtiGameSessionsRepository, {
  OpenSessionWithGameInfo,
} from '../../../db/repository/EtiGameSessions'

type ResponseDataType = Static<typeof gamesListResponseDataType>

const formatGames = (gamesWithPlayers: OpenSessionWithGameInfo[]) => {
  const currentlyPlayedGames = new Map<string, ResponseDataType>()

  gamesWithPlayers.forEach((entry) => {
    const { gameName } = entry
    let game = currentlyPlayedGames.get(gameName)

    if (!game) {
      game = {
        gameName,
        gamedigId: entry.gamedigId,
        etiGameId: entry.etiGameId,
        playerAmount: 0,
        players: [],
      }
      currentlyPlayedGames.set(gameName, game)
    }
    game.playerAmount += 1
    game.players.push({
      name: entry.player,
      id: entry.playerId,
      userId: entry.userId,
      isLinked: entry.isLinked,
      startedAt: entry.startedAt.toISOString(),
    })
  })

  // games with as many players go by name, so they keep their order from one request to the next
  return [...currentlyPlayedGames.values()].sort(
    (gameA, gameB) =>
      gameB.playerAmount - gameA.playerAmount ||
      gameA.gameName.localeCompare(gameB.gameName),
  )
}

const schema = {
  description: 'List currently played games',
  tags: ['playing'],
  response: {
    200: gamesListPayloadSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'GET',
    url: '/games',
    schema,
    config: { isPermissionNeeded: false, name: 'playingGamesList' },
    handler: async () => {
      const sessionsRepository = new EtiGameSessionsRepository(fastify.db)
      const games = await sessionsRepository.findOpenWithGameInfo()

      return formatGames(games)
    },
  })
}

export default routes
