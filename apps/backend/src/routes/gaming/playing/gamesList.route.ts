import {
  FastifyPluginAsyncTypebox,
  Static,
} from '@fastify/type-provider-typebox'
import { PlayingTable } from '@repo/shared/src/db/schema/independent/playing'
import {
  gamesListResponseDataType,
  gamesListPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import PlayingRepository, { PlayingWithGameInfo } from '../../../db/repository/Playing'

type ResponseDataType = Static<typeof gamesListResponseDataType>

const formatGames = (gamesWithPlayers: PlayingWithGameInfo[]) => {
  const currentlyPlayedGames: ResponseDataType[] = []

  gamesWithPlayers.forEach((entry) => {
    const gameName = entry.gameName
    let gameIndex = currentlyPlayedGames.findIndex(
      (game) => game.gameName === gameName,
    )

    if (gameIndex === -1) {
      currentlyPlayedGames.push({
        gameName: gameName,
        gamedigId: entry.gamedigId,
        playerAmount: 0,
        players: [],
      })
      gameIndex = currentlyPlayedGames.length - 1
    }
    currentlyPlayedGames[gameIndex].playerAmount += 1
    currentlyPlayedGames[gameIndex].players.push(entry.player)
  })

  return currentlyPlayedGames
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
    config: { isPermissionNeeded: false, name: 'gamesList' },
    handler: async () => {
      const playingRepository = new PlayingRepository(fastify.db)
      const games = await playingRepository.findAllWithGameInfo()

      return formatGames(games)
    },
    wsHandler: (socket) => {
      const playingRepository = new PlayingRepository(fastify.db)

      // eslint-disable-next-line @typescript-eslint/no-misused-promises
      socket.on('message', async () => {
        const games = await playingRepository.findAllWithGameInfo()
        socket.send(JSON.stringify(formatGames(games)))
      })

      fastify.playingService.onUpdate(async () => {
        const games = await playingRepository.findAllWithGameInfo()
        socket.send(JSON.stringify(formatGames(games)))
      })
    },
  })
}

export default routes
