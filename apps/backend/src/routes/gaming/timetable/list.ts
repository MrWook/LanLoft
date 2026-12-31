import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { selectTimetableTableSchema } from '../../../db/schema/independent/timetable'
import TimetableRepository from '../../../db/repository/Timetable'

const schema = {
  description: 'List timetable',
  tags: ['timetable'],
  response: {
    200: selectTimetableTableSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/timetable',
    { schema, config: { isPermissionNeeded: false, name: 'timetableList' } },
    async () => {
      const timetableRepository = new TimetableRepository(fastify.db)

      return await timetableRepository.find()
    },
  )
}

export default routes
