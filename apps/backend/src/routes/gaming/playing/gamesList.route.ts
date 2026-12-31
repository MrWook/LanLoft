import {
  FastifyPluginAsyncTypebox,
  Static,
  Type,
} from '@fastify/type-provider-typebox'
import { PlayingTable } from '@repo/shared/src/db/schema/independent/playing'
import PlayingRepository from '../../../db/repository/Playing'

const responseDataTypeBox = Type.Object({
  name: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(Type.String()),
})

type ResponseDataType = Static<typeof responseDataTypeBox>

const formatGames = (games: PlayingTable[]) => {
  const currentlyPlayedGames: ResponseDataType[] = []

  games.forEach((entry) => {
    const gameName = entry.game
    let gameIndex = currentlyPlayedGames.findIndex(
      (game) => game.name === gameName,
    )

    if (gameIndex === -1) {
      currentlyPlayedGames.push({
        name: gameName,
        playerAmount: 0,
        players: [],
      })
      gameIndex = games.length - 1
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
    200: Type.Array(responseDataTypeBox),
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
      const games = await playingRepository.findAll()

      return formatGames(games)
    },
    wsHandler: (socket) => {
      const playingRepository = new PlayingRepository(fastify.db)

      // eslint-disable-next-line @typescript-eslint/no-misused-promises
      socket.on('message', async () => {
        const games = await playingRepository.findAll()
        socket.send(JSON.stringify(formatGames(games)))
      })

      fastify.playingService.onUpdate(async () => {
        const games = await playingRepository.findAll()
        socket.send(JSON.stringify(formatGames(games)))
      })
    },
  })
}

export default routes
