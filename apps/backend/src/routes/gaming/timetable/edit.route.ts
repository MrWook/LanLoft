import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editTimetableParamsSchema,
  editTimetableBodySchema,
  editTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/editTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'
import parseEntry from './helper/parseEntry'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit timetable entry',
    tags: ['timetable'],
    params: editTimetableParamsSchema,
    body: editTimetableBodySchema,
    response: {
      200: editTimetablePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'timetableEdit',
        liveUpdateTopics: [LiveUpdateTopic.TIMETABLE],
      },
    },
    async (request) => {
      const timetableRepository = new TimetableRepository(fastify.db)

      const { loaded, ...entry } = request.body
      const result = await timetableRepository.update(
        request.params.id,
        parseEntry(fastify, entry, 'timetableEdit'),
        { ...loaded, start: new Date(loaded.start), end: new Date(loaded.end) },
      )
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'timetableEdit' })
      }
      if (result === 'changed') {
        throw fastify.customErrors.timetableEntryChanged({
          origin: 'timetableEdit',
        })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
