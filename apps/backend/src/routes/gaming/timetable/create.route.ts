import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createTimetableBodySchema,
  createTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create timetable entry',
    tags: ['timetable'],
    body: createTimetableBodySchema,
    response: {
      200: createTimetablePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'timetableCreate',
        liveUpdateTopics: [LiveUpdateTopic.TIMETABLE],
      },
    },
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
