import { describe, expect, it } from 'vitest'
import getAnnouncementsSince from './getAnnouncementsSince'

describe('getAnnouncementsSince', () => {
  // 14:00 in Berlin
  const now = new Date('2019-11-22T13:00:00.000Z')

  it('should start at midnight of the start day in the party time zone', () => {
    expect(getAnnouncementsSince('2019-11-21', now, 'Europe/Berlin')).toEqual(
      new Date('2019-11-20T23:00:00.000Z'),
    )
  })

  it('should start at the start day of the LAN party when the setting carries a time', () => {
    expect(
      getAnnouncementsSince('2019-11-21T00:00:00.000Z', now, 'Europe/Berlin'),
    ).toEqual(new Date('2019-11-20T23:00:00.000Z'))
  })

  it('should start at midnight today in the party time zone while the LAN party lies ahead', () => {
    expect(getAnnouncementsSince('2019-12-24', now, 'Europe/Berlin')).toEqual(
      new Date('2019-11-21T23:00:00.000Z'),
    )
  })

  it('should count today in the party time zone shortly after its midnight', () => {
    // 00:30 in Berlin, still the day before in UTC
    const afterMidnight = new Date('2019-11-21T23:30:00.000Z')

    expect(
      getAnnouncementsSince('2019-12-24', afterMidnight, 'Europe/Berlin'),
    ).toEqual(new Date('2019-11-21T23:00:00.000Z'))
  })

  it('should follow a time zone west of UTC', () => {
    expect(
      getAnnouncementsSince('2019-11-21', now, 'America/New_York'),
    ).toEqual(new Date('2019-11-21T05:00:00.000Z'))
  })

  it.each([undefined, '', 'next friday'])(
    'should not filter with the setting %s',
    (lanPartyStart) => {
      expect(
        getAnnouncementsSince(lanPartyStart, now, 'Europe/Berlin'),
      ).toBeNull()
    },
  )
})
