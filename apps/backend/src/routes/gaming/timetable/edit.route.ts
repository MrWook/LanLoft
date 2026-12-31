import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertTimetableTableSchema } from '@repo/shared/src/db/schema/independent/timetable'
import TimetableRepository from '../../../db/repository/Timetable'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit timetable entry',
    tags: ['timetable'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: Type.Omit(insertTimetableTableSchema, ['id']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'timetableEdit' } },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      await timetableRepository.update(request.params.id, {
        ...request.body,
        start: new Date(request.body.start),
        end: new Date(request.body.end),
      })
    },
  )
}

export default routes
