import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  remindTimetableParamsSchema,
  remindTimetableBodySchema,
} from '@repo/shared/src/api/gaming/timetable/remindTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'
import TimetableRemindersRepository from '../../../db/repository/TimetableReminders'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'timetableRemind'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Turn the reminder of the logged in user for an entry on or off',
    tags: ['timetable'],
    params: remindTimetableParamsSchema,
    body: remindTimetableBodySchema,
    response: {
      200: { type: 'null' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id/remind',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request, reply) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const entry = await new TimetableRepository(fastify.db).findById(
        request.params.id,
      )
      if (!entry) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }

      const isSet = await new TimetableRemindersRepository(fastify.db).set(
        entry.id,
        userId,
        request.body.remind,
      )
      if (!isSet) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
      return reply.send()
    },
  )
}

export default routes
