import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import TimetableRepository from '../../../db/repository/Timetable'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove timetable entry',
  tags: ['timetable'],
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
    '/timetable/:id',
    { schema, config: { isPermissionNeeded: true, name: 'timetableDelete' } },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      await timetableRepository.remove(request.params.id)
    },
  )
}

export default routes
