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

type ResponseDataType = Static<typeof gamesListResponseDataType>

const formatGames = (gamesWithPlayers: PlayingWithGameInfo[]) => {
  const currentlyPlayedGames: ResponseDataType[] = []

  gamesWithPlayers.forEach((entry) => {
    const { gameName } = entry
    let gameIndex = currentlyPlayedGames.findIndex(
      (game) => game.gameName === gameName,
    )

    if (gameIndex === -1) {
      currentlyPlayedGames.push({
        gameName,
        gamedigId: entry.gamedigId!,
        etiGameId: entry.etiGameId,
        playerAmount: 0,
        players: [],
      })
      gameIndex = currentlyPlayedGames.length - 1
    }
    currentlyPlayedGames[gameIndex].playerAmount += 1
    currentlyPlayedGames[gameIndex].players.push(entry.player)
  })

  return currentlyPlayedGames.sort((gameA, gameB) => {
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
      const games = await playingRepository.findAllWithGameInfo()

      return formatGames(games)
    },
    // wsHandler: (socket) => {
    //   const playingRepository = new PlayingRepository(fastify.db)
    //
    //   // eslint-disable-next-line @typescript-eslint/no-misused-promises
    //   socket.on('message', async () => {
    //     const games = await playingRepository.findAll()
    //     socket.send(JSON.stringify(formatGames(games)))
    //   })
    //
    //   fastify.playingService.onUpdate(async () => {
    //     const games = await playingRepository.findAll()
    //     socket.send(JSON.stringify(formatGames(games)))
    //   })
    // },
  })
}

export default routes
