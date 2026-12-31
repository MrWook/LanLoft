import {
  FastifyPluginAsyncTypebox,
  Static,
  Type,
} from '@fastify/type-provider-typebox'
import PlayingRepository from '../../../db/repository/Playing'
import { selectPlayingSchema } from '../../../db/schema/independent/playing'

const responseDataTypeBox = Type.Object({
  name: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(Type.String()),
})

type ResponseDataType = Static<typeof responseDataTypeBox>

const schema = {
  description: 'List currently played games',
  tags: ['playing'],
  body: selectPlayingSchema,
  response: {
    200: responseDataTypeBox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/playing/games',
    { schema, config: { isPermissionNeeded: false, name: 'gamesList' } },
    async () => {
      const playingRepository = new PlayingRepository(fastify.db)
      const games = await playingRepository.findAll()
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
    },
  )
}

export default routes
