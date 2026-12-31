import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removeTimetableParamsSchema,
  removeTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/removeTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove timetable entry',
    tags: ['timetable'],
    params: removeTimetableParamsSchema,
    response: {
      200: removeTimetablePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'timetableDelete' } },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      await timetableRepository.remove(request.params.id)
    },
  )
}

export default routes
