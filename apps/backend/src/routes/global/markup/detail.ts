import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import MarkupContentRepository from '../../../db/repository/MarkupContent'

const schema = {
  description: 'Get markup details',
  tags: ['markup'],
  querystring: Type.Object({
    name: Type.String(),
    language: Type.String(),
  }),
  response: {
    200: Type.Object({
      id: Type.Number(),
      content: Type.String(),
    }),
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/markup/detail',
    { schema, config: { isPermissionNeeded: false, name: 'markupDetails' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      const markupContent = await markupContentRepository.findByNameAndLanguage(
        request.query.name,
        request.query.language,
      )
      if (!markupContent) {
        throw fastify.customErrors.notFound({
          origin: 'markupDetails',
        })
      }
      return markupContent
    },
  )
}

export default routes
