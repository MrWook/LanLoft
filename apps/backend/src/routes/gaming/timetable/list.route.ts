import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List timetable',
    tags: ['timetable'],
    response: {
      200: listTimetablePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'timetableList' } },
    async () => {
      const timetableRepository = new TimetableRepository(fastify.db)

      return await timetableRepository.findAll()
    },
  )
}

export default routes
