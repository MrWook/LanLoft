import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import PartiesRepository from '../../../db/repository/Parties'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import icsRoute from './ics.route'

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
    vi.spyOn(PartiesRepository.prototype, 'findLastId').mockResolvedValue(3)
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
      'Winter LAN',
    )

    const app = await setupFastify()
    app.register(icsRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'GET',
      url: '/timetable.ics',
      headers: { host: 'lan.example' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe(
      'text/calendar; charset=utf-8',
    )
    expect(response.body.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(response.body).toContain('UID:timetable-3-2@lan.example')
    expect(response.body).toContain('LAST-MODIFIED:20261120T090000Z')
    expect(response.body).toContain('X-WR-CALNAME:Winter LAN')
  })
})
