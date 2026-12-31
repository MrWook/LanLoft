import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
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
      },
      {
        id: 2,
        title: 'Finals',
        details: null,
        start: new Date('2026-11-22T17:00:00Z'),
        end: new Date('2026-11-22T18:00:00Z'),
      },
    ])
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
      'Winter LAN',
    )

    const app = await setupFastify()
    app.register(icsRoute, { prefix: '/timetable' })
    const response = await app.inject({ method: 'GET', url: '/timetable.ics' })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe(
      'text/calendar; charset=utf-8',
    )
    expect(response.body.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(response.body).toContain('UID:timetable-2@lanloft')
    expect(response.body).toContain('X-WR-CALNAME:Winter LAN')
  })
})
