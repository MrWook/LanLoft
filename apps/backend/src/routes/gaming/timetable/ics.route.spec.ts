import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import TournamentRepository from '../../../db/repository/Tournament'
import PartiesRepository from '../../../db/repository/Parties'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import icsRoute from './ics.route'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

const mockSettings = (showTournaments: string | null) =>
  vi
    .spyOn(SettingsRepository.prototype, 'findValue')
    .mockImplementation(async (name) =>
      name === 'name' ? 'Winter LAN' : showTournaments,
    )

const requestCalendar = async () => {
  const app = await setupFastify()
  app.register(icsRoute, { prefix: '/timetable' })
  return await app.inject({
    method: 'GET',
    url: '/timetable.ics',
    headers: { host: 'lan.example' },
  })
}

// The lines of the one VEVENT whose UID starts with the prefix
const eventOf = (body: string, uidPrefix: string) => {
  const event = body
    .split('BEGIN:VEVENT')
    .find((part) => part.includes(`UID:${uidPrefix}`))
  return event?.split('END:VEVENT')[0] ?? ''
}

describe('GET /gaming/timetable.ics', () => {
  it('should serve one VEVENT per entry as text/calendar', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findAll').mockResolvedValue([
      {
        id: 1,
        title: 'Opening',
        details: 'Welcome',
        start: new Date('2026-11-21T17:00:00Z'),
        end: new Date('2026-11-21T18:00:00Z'),
        updatedAt: new Date('2026-11-20T09:00:00Z'),
      },
      {
        id: 2,
        title: 'Finals',
        details: '',
        start: new Date('2026-11-22T17:00:00Z'),
        end: new Date('2026-11-22T18:00:00Z'),
        updatedAt: new Date('2026-11-20T09:00:00Z'),
      },
    ])
    vi.spyOn(
      TournamentRepository.prototype,
      'listForTimetable',
    ).mockResolvedValue([])
    vi.spyOn(PartiesRepository.prototype, 'findLastId').mockResolvedValue(3)
    mockSettings(null)

    const response = await requestCalendar()

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe(
      'text/calendar; charset=utf-8',
    )
    expect(response.body.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(response.body).toContain('UID:timetable-3-2@lan.example')
    expect(response.body).toContain('LAST-MODIFIED:20261120T090000Z')
    expect(response.body).toContain('X-WR-CALNAME:Winter LAN')
  })

  describe('with a tournament', () => {
    const mockTournament = () => {
      vi.spyOn(TimetableRepository.prototype, 'findAll').mockResolvedValue([])
      const listMock = vi
        .spyOn(TournamentRepository.prototype, 'listForTimetable')
        .mockResolvedValue([
          {
            id: 7,
            name: 'LAN Cup',
            startsAt: new Date('2026-11-21T19:00:00Z'),
            status: TournamentStatus.REGISTRATION,
            gameName: 'Quake',
            updatedAt: new Date('2026-11-20T10:15:00Z'),
          },
        ])
      vi.spyOn(PartiesRepository.prototype, 'findLastId').mockResolvedValue(3)
      mockSettings('true')
      return listMock
    }

    it('writes a tournament with its own UID', async () => {
      mockTournament()

      const response = await requestCalendar()

      expect(response.body).toContain('UID:tournament-3-7@lan.example')
      expect(response.body).toContain('SUMMARY:LAN Cup')
      expect(response.body).toContain('DTSTART:20261121T190000Z')
    })

    it('writes a tournament without DTEND', async () => {
      mockTournament()

      const response = await requestCalendar()

      expect(eventOf(response.body, 'tournament-')).not.toContain('DTEND')
    })

    // A fixed text would be in one language for every party, and would be wrong for a running tournament
    it('writes a tournament without a description', async () => {
      mockTournament()

      const response = await requestCalendar()

      expect(eventOf(response.body, 'tournament-')).not.toContain('DESCRIPTION')
    })

    it('writes LAST-MODIFIED from updatedAt', async () => {
      mockTournament()

      const response = await requestCalendar()

      expect(eventOf(response.body, 'tournament-')).toContain(
        'LAST-MODIFIED:20261120T101500Z',
      )
    })

    it('leaves out the tournaments when the setting is off', async () => {
      const listMock = mockTournament()
      mockSettings('false')

      const response = await requestCalendar()

      expect(response.body).not.toContain('BEGIN:VEVENT')
      expect(listMock).not.toHaveBeenCalled()
    })
  })
})
