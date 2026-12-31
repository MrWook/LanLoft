import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertTimetableTableSchema } from '../../../db/schema/independent/timetable'
import TimetableRepository from '../../../db/repository/Timetable'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create timetable entry',
    tags: ['timetable'],
    body: Type.Omit(insertTimetableTableSchema, ['id']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/timetable',
    { schema, config: { isPermissionNeeded: true, name: 'timetableCreate' } },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      return await timetableRepository.create(request.body)
    },
  )
}

export default routes
