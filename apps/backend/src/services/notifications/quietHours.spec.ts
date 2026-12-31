import { describe, expect, it } from 'vitest'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { isQuietAt, resolveQuietHours } from './quietHours'

describe('resolveQuietHours', () => {
  const defaults = { start: '01:00', end: '09:00' }

  it('hands the default hours to a user in mode default', () => {
    const user = {
      quietHoursMode: QuietHoursMode.DEFAULT,
      quietHoursStart: null,
      quietHoursEnd: null,
    }
    expect(resolveQuietHours(user, defaults)).toEqual({
      start: '01:00',
      end: '09:00',
    })
  })

  it('returns null when the default has no start', () => {
    const user = {
      quietHoursMode: QuietHoursMode.DEFAULT,
      quietHoursStart: null,
      quietHoursEnd: null,
    }
    expect(resolveQuietHours(user, { start: '', end: '09:00' })).toBeNull()
  })

  it('returns the own hours of a user in mode custom', () => {
    const user = {
      quietHoursMode: QuietHoursMode.CUSTOM,
      quietHoursStart: '23:00',
      quietHoursEnd: '07:00',
    }
    expect(resolveQuietHours(user, defaults)).toEqual({
      start: '23:00',
      end: '07:00',
    })
  })

  it('returns null in mode off', () => {
    const user = {
      quietHoursMode: QuietHoursMode.OFF,
      quietHoursStart: '23:00',
      quietHoursEnd: '07:00',
    }
    expect(resolveQuietHours(user, defaults)).toBeNull()
  })

  it('returns null in mode custom with a missing hour', () => {
    const user = {
      quietHoursMode: QuietHoursMode.CUSTOM,
      quietHoursStart: '23:00',
      quietHoursEnd: null,
    }
    expect(resolveQuietHours(user, defaults)).toBeNull()
  })
})

describe('isQuietAt', () => {
  // Berlin is UTC+1 in January, so 23:59 UTC is 00:59 there.
  const berlin = (time: string) => new Date(`2026-01-15T${time}:00Z`)
  const atBerlin = (hour: string) => {
    const [h, m] = hour.split(':').map(Number)
    return berlin(
      `${String((h + 23) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    )
  }

  it('treats the start minute as inside and the end minute as outside', () => {
    const hours = { start: '01:00', end: '09:00' }
    expect(isQuietAt(atBerlin('00:59'), hours, 'Europe/Berlin')).toBe(false)
    expect(isQuietAt(atBerlin('01:00'), hours, 'Europe/Berlin')).toBe(true)
    expect(isQuietAt(atBerlin('08:59'), hours, 'Europe/Berlin')).toBe(true)
    expect(isQuietAt(atBerlin('09:00'), hours, 'Europe/Berlin')).toBe(false)
  })

  it('handles a night that crosses midnight', () => {
    const hours = { start: '23:00', end: '07:00' }
    expect(isQuietAt(atBerlin('23:59'), hours, 'Europe/Berlin')).toBe(true)
    expect(isQuietAt(atBerlin('00:00'), hours, 'Europe/Berlin')).toBe(true)
    expect(isQuietAt(atBerlin('07:00'), hours, 'Europe/Berlin')).toBe(false)
  })

  it('has no night when start equals end', () => {
    expect(
      isQuietAt(
        atBerlin('12:00'),
        { start: '12:00', end: '12:00' },
        'Europe/Berlin',
      ),
    ).toBe(false)
  })

  it('is never quiet without hours', () => {
    expect(isQuietAt(atBerlin('03:00'), null, 'Europe/Berlin')).toBe(false)
  })
})
