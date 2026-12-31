import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import TimetableRepository from '../../../db/repository/Timetable'
import PartiesRepository from '../../../db/repository/Parties'
import SettingsRepository from '../../../db/repository/Settings'
import { toICalendar } from '../../../services/timetable/icalendar'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Timetable as an iCalendar feed',
    tags: ['timetable'],
    response: {
      200: Type.String(),
    },
  }
  fastify.get(
    '.ics',
    { schema, config: { isPermissionNeeded: false, name: 'timetableIcs' } },
    async (request, reply) => {
      const [entries, name, partyId] = await Promise.all([
        new TimetableRepository(fastify.db).findAll(),
        new SettingsRepository(fastify.db).findValue('name'),
        new PartiesRepository(fastify.db).findLastId(),
      ])

      // The ids of the entries start at 1 with every party and on every install, so the UID adds the party and the host.
      const calendar = toICalendar(
        {
          name: name ?? '',
          events: entries.map((entry) => ({
            uid: `timetable-${partyId}-${entry.id}@${request.hostname}`,
            title: entry.title,
            details: entry.details,
            start: entry.start,
            end: entry.end,
            lastModified: entry.updatedAt,
          })),
        },
        new Date(),
      )

      return reply.type('text/calendar; charset=utf-8').send(calendar)
    },
  )
}

export default routes
