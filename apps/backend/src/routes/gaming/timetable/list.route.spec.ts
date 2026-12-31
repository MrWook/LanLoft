import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import TournamentRepository from '../../../db/repository/Tournament'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import listTimetableRoute from './list.route'
import type { ListTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

const tournamentRow = (startsAt: string) => ({
  id: 7,
  name: 'LAN Cup',
  startsAt: new Date(startsAt),
  status: TournamentStatus.REGISTRATION,
  gameName: 'Quake',
  updatedAt: new Date('2026-11-20T09:00:00Z'),
})

const mockSetting = (value: string | null) =>
  vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(value)

const requestList = async () => {
  const app = await setupFastify()
  app.register(listTimetableRoute, { prefix: '/list' })
  return await app.inject({ method: 'GET', url: '/list' })
}

describe('GET /gaming/timetable/list', () => {
  it('should return timetable successfully', async () => {
    const findAllMock = vi
      .spyOn(TimetableRepository.prototype, 'findAll')
      .mockResolvedValue([
        {
          id: 1,
          title: 'Event 1',
          details: 'Details 1',
          start: new Date(),
          end: new Date(),
          updatedAt: new Date(),
        },
      ])
    vi.spyOn(
      TournamentRepository.prototype,
      'listForTimetable',
    ).mockResolvedValue([])
    mockSetting(null)

    const response = await requestList()

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListTimetablePayloadSchema>()
    expect(payload).toHaveLength(1)
    expect(payload[0]).toMatchObject({ kind: 'entry', id: 1, title: 'Event 1' })
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('returns a tournament with its kind and id', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findAll').mockResolvedValue([])
    vi.spyOn(
      TournamentRepository.prototype,
      'listForTimetable',
    ).mockResolvedValue([tournamentRow('2026-11-21T18:00:00Z')])
    mockSetting('true')

    const response = await requestList()

    expect(response.statusCode).toBe(200)
    expect(response.json<ListTimetablePayloadSchema>()).toEqual([
      {
        kind: 'tournament',
        tournamentId: 7,
        title: 'LAN Cup',
        start: '2026-11-21T18:00:00.000Z',
        checkInOpen: false,
        progress: 'notStarted',
        gameName: 'Quake',
      },
    ])
  })

  it('leaves out the tournaments when the setting is off', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findAll').mockResolvedValue([])
    const listMock = vi
      .spyOn(TournamentRepository.prototype, 'listForTimetable')
      .mockResolvedValue([tournamentRow('2026-11-21T18:00:00Z')])
    const settingMock = mockSetting('false')

    const response = await requestList()

    expect(response.statusCode).toBe(200)
    expect(response.json<ListTimetablePayloadSchema>()).toEqual([])
    expect(settingMock).toHaveBeenCalledWith('timetableShowTournaments')
    expect(listMock).not.toHaveBeenCalled()
  })

  it('shows a changed start at once', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findAll').mockResolvedValue([])
    vi.spyOn(TournamentRepository.prototype, 'listForTimetable')
      .mockResolvedValueOnce([tournamentRow('2026-11-21T18:00:00Z')])
      .mockResolvedValueOnce([tournamentRow('2026-11-21T19:30:00Z')])
    mockSetting('true')

    const first = await requestList()
    const second = await requestList()

    expect(first.json<ListTimetablePayloadSchema>()[0].start).toBe(
      '2026-11-21T18:00:00.000Z',
    )
    expect(second.json<ListTimetablePayloadSchema>()[0].start).toBe(
      '2026-11-21T19:30:00.000Z',
    )
  })
})
