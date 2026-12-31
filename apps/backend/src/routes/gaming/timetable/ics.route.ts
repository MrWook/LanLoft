import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import TimetableRepository from '../../../db/repository/Timetable'
import TournamentRepository from '../../../db/repository/Tournament'
import PartiesRepository from '../../../db/repository/Parties'
import SettingsRepository from '../../../db/repository/Settings'
import { toICalendar } from '../../../services/timetable/icalendar'
import { findTimetableTournaments } from './helper/findTimetableTournaments'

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
      const settingsRepository = new SettingsRepository(fastify.db)
      const [entries, tournaments, name, partyId] = await Promise.all([
        new TimetableRepository(fastify.db).findAll(),
        findTimetableTournaments(
          settingsRepository,
          new TournamentRepository(fastify.db),
        ),
        settingsRepository.findValue('name'),
        new PartiesRepository(fastify.db).findLastId(),
      ])

      // The ids of the entries and of the tournaments start at 1 with every party and on every install, so the UID adds
      // the party and the host. The prefix keeps an entry and a tournament of the same id apart.
      const entryEvents = entries.map((entry) => ({
        uid: `timetable-${partyId}-${entry.id}@${request.hostname}`,
        title: entry.title,
        details: entry.details,
        start: entry.start,
        end: entry.end,
        lastModified: entry.updatedAt,
      }))
      // A tournament has no end: it lasts as long as its matches do. It has no description either, as a fixed text
      // would be in one language for every party.
      const tournamentEvents = tournaments.map((tournament) => ({
        uid: `tournament-${partyId}-${tournament.id}@${request.hostname}`,
        title: tournament.name,
        details: null,
        start: tournament.startsAt,
        end: null,
        lastModified: tournament.updatedAt,
      }))
      const calendar = toICalendar(
        {
          name: name ?? '',
          events: [...entryEvents, ...tournamentEvents],
        },
        new Date(),
      )

      return reply.type('text/calendar; charset=utf-8').send(calendar)
    },
  )
}

export default routes
