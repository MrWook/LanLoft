import { describe, expect, it } from 'vitest'
import { parseISO, startOfDay } from 'date-fns'
import getAnnouncementsSince from './getAnnouncementsSince'

describe('getAnnouncementsSince', () => {
  // Local time, like the result of parseISO
  const now = new Date(2019, 10, 22, 14, 0)

  it('should start at the start day of the LAN party', () => {
    expect(getAnnouncementsSince('2019-11-21', now)).toEqual(
      new Date(2019, 10, 21),
    )
  })

  // Saving /admin/settings stores the start day as a Date, which serializes to UTC midnight
  it('should start at the start day of the LAN party when the setting carries a time', () => {
    expect(getAnnouncementsSince('2019-11-21T00:00:00.000Z', now)).toEqual(
      startOfDay(parseISO('2019-11-21')),
    )
  })

  it('should start today while the LAN party lies ahead', () => {
    expect(getAnnouncementsSince('2019-12-24', now)).toEqual(
      new Date(2019, 10, 22),
    )
  })

  it.each([undefined, '', 'next friday'])(
    'should not filter with the setting %s',
    (lanPartyStart) => {
      expect(getAnnouncementsSince(lanPartyStart, now)).toBeNull()
    },
  )
})
