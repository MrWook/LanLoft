import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listTimetableRemindersPayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetableReminders.schema'
import TimetableRemindersRepository from '../../../db/repository/TimetableReminders'
import TournamentRemindersRepository from '../../../db/repository/TournamentReminders'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'timetableReminders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The timetable entries and tournaments the logged in user wants a reminder for',
    tags: ['timetable'],
    response: {
      200: listTimetableRemindersPayloadSchema,
    },
  }

  fastify.get(
    '/reminders',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const timetableIds = await new TimetableRemindersRepository(
        fastify.db,
      ).findForUser(userId)
      const tournamentIds = await new TournamentRemindersRepository(
        fastify.db,
      ).findForUser(userId)
      return { timetableIds, tournamentIds }
    },
  )
}

export default routes
