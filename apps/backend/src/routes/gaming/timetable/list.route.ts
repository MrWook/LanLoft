import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import TimetableRepository from '../../../db/repository/Timetable'
import TournamentRepository from '../../../db/repository/Tournament'
import SettingsRepository from '../../../db/repository/Settings'
import mergeTournamentEntries from './helper/mergeTournamentEntries'
import { findTimetableTournaments } from './helper/findTimetableTournaments'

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
      const [entries, tournaments] = await Promise.all([
        new TimetableRepository(fastify.db).findAll(),
        findTimetableTournaments(
          new SettingsRepository(fastify.db),
          new TournamentRepository(fastify.db),
        ),
      ])

      return mergeTournamentEntries(entries, tournaments)
    },
  )
}

export default routes
