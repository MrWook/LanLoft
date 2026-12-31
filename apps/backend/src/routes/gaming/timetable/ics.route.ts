import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import TimetableRepository from '../../../db/repository/Timetable'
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
    async (_request, reply) => {
      const [entries, name] = await Promise.all([
        new TimetableRepository(fastify.db).findAll(),
        new SettingsRepository(fastify.db).findValue('name'),
      ])

      const calendar = toICalendar(
        {
          name: name ?? '',
          events: entries.map((entry) => ({
            uid: `timetable-${entry.id}@lanloft`,
            title: entry.title,
            details: entry.details,
            start: entry.start,
            end: entry.end,
          })),
        },
        new Date(),
      )

      return reply.type('text/calendar; charset=utf-8').send(calendar)
    },
  )
}

export default routes
