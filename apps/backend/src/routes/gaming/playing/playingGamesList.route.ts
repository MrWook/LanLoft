import {
  FastifyPluginAsyncTypebox,
  Static,
} from '@fastify/type-provider-typebox'
import {
  gamesListResponseDataType,
  gamesListPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import PlayingRepository, {
  PlayingWithGameInfo,
} from '../../../db/repository/Playing'
import { playingSeenSince } from '../../../services/Playing'

type ResponseDataType = Static<typeof gamesListResponseDataType>

const formatGames = (gamesWithPlayers: PlayingWithGameInfo[]) => {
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
    game.players.push({ name: entry.player, hash: entry.hash })
  })

  return [...currentlyPlayedGames.values()].sort((gameA, gameB) => {
    return gameA.playerAmount > gameB.playerAmount ? -1 : 1
  })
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
      const playingRepository = new PlayingRepository(fastify.db)
      const games = await playingRepository.findAllWithGameInfo(
        playingSeenSince(new Date()),
      )

      return formatGames(games)
    },
  })
}

export default routes
