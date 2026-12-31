import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'
import GameInformationRepository from '../../../db/repository/GameInformation'

const schema = {
  description: 'Remove games entry',
  tags: ['games'],
  params: Type.Object({
    slug: Type.String(),
  }),
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.delete(
    '/game-information/:slug',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'gameInformationDelete' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      await gameInformationRepository.remove(request.params.slug, '')
    },
  )
}

export default routes
