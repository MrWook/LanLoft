import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  detailMarkupQuerystringSchema,
  detailMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/detailMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Get markup details',
    tags: ['markup'],
    querystring: detailMarkupQuerystringSchema,
    response: {
      200: detailMarkupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/detail',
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
