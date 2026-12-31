import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import MarkupContentRepository from '../../../db/repository/MarkupContent'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove markup entry',
  tags: ['markup'],
  params: Type.Object({
    id: Type.Number(),
  }),
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.delete(
    '/markup/:id',
    { schema, config: { isPermissionNeeded: true, name: 'markupDelete' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      await markupContentRepository.remove(request.params.id)
    },
  )
}

export default routes
