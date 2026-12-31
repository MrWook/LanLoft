import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import ListsRepository from '../../../db/repository/List'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove rules entry',
  tags: ['rules'],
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
    '/rules/:id',
    { schema, config: { isPermissionNeeded: true, name: 'rulesDelete' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.remove(request.params.id)
    },
  )
}

export default routes
