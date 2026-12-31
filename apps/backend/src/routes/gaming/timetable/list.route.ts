import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { selectTimetableTableSchema } from '@repo/db/src/schema/independent/timetable'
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
    '',
    { schema, config: { isPermissionNeeded: false, name: 'timetableList' } },
    async () => {
      const timetableRepository = new TimetableRepository(fastify.db)

      return await timetableRepository.find()
    },
  )
}

export default routes
