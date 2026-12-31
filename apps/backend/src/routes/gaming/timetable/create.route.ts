import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertTimetableTableSchema } from '@repo/shared/src/db/schema/independent/timetable'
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
    '',
    { schema, config: { isPermissionNeeded: true, name: 'timetableCreate' } },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      return await timetableRepository.create({
        ...request.body,
        start: new Date(request.body.start),
        end: new Date(request.body.end),
      })
    },
  )
}

export default routes
