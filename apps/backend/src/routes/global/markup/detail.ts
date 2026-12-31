import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import MarkupContentRepository from '../../../db/repository/MarkupContent'
import { selectMarkupContentSchema } from '../../../db/schema/independent/markupContent'

const schema = {
  description: 'Get markup details',
  tags: ['markup'],
  params: Type.Object({
    id: Type.Number(),
  }),
  response: {
    200: selectMarkupContentSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/markup/:id',
    { schema, config: { isPermissionNeeded: false, name: 'markupDetails' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      const markupContent = await markupContentRepository.findById(
        request.params.id,
      )
      if (markupContent.length === 0) {
        throw fastify.customErrors.notFound({
          origin: 'getGameDetails',
        })
      }
      return markupContent[0]
    },
  )
}

export default routes
