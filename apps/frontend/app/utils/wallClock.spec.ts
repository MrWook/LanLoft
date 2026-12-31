import { describe, expect, it } from 'vitest'
import {
  eachPartyDay,
  fromDateTimeField,
  fromWallClock,
  toDateTimeField,
  toWallClock,
} from './wallClock'

describe('wallClock', () => {
  describe('toWallClock', () => {
    it('should give the wall clock of the zone', () => {
      const instant = new Date('2019-11-22T13:00:00Z')

      expect(toWallClock(instant, 'Europe/Berlin')).toBe('2019-11-22 14:00')
      expect(toWallClock(instant, 'America/New_York')).toBe('2019-11-22 08:00')
      expect(toWallClock(instant, 'UTC')).toBe('2019-11-22 13:00')
    })

    it('should follow summer time', () => {
      expect(
        toWallClock(new Date('2026-07-01T12:00:00Z'), 'Europe/Berlin'),
      ).toBe('2026-07-01 14:00')
    })

    it('should move to the next day after midnight of the zone', () => {
      expect(
        toWallClock(new Date('2019-11-22T23:30:00Z'), 'Europe/Berlin'),
      ).toBe('2019-11-23 00:30')
    })
  })

  describe('fromWallClock', () => {
    it('should give the instant of a wall clock in the zone', () => {
      expect(fromWallClock('2019-11-22 14:00', 'Europe/Berlin')).toEqual(
        new Date('2019-11-22T13:00:00Z'),
      )
      expect(fromWallClock('2026-07-01 14:00', 'Europe/Berlin')).toEqual(
        new Date('2026-07-01T12:00:00Z'),
      )
      expect(fromWallClock('2019-11-22 08:00', 'America/New_York')).toEqual(
        new Date('2019-11-22T13:00:00Z'),
      )
    })

    it('should take the offset of the result next to a change of the clock', () => {
      // 01:30 is still summer time, 03:30 already winter time
      expect(fromWallClock('2026-10-25 01:30', 'Europe/Berlin')).toEqual(
        new Date('2026-10-24T23:30:00Z'),
      )
      expect(fromWallClock('2026-10-25 03:30', 'Europe/Berlin')).toEqual(
        new Date('2026-10-25T02:30:00Z'),
      )
    })

    it('should move a time the clock skips an hour later', () => {
      expect(fromWallClock('2026-03-29 02:30', 'Europe/Berlin')).toEqual(
        new Date('2026-03-29T01:30:00Z'),
      )
    })

    it('should give back the instant of toWallClock', () => {
      const instant = new Date('2026-10-17T12:00:00Z')

      expect(
        fromWallClock(toWallClock(instant, 'Europe/Berlin'), 'Europe/Berlin'),
      ).toEqual(instant)
    })
  })

  describe('eachPartyDay', () => {
    it('should give every day from start to end in UTC', () => {
      expect(
        eachPartyDay(
          new Date('2019-11-21T00:00:00Z'),
          new Date('2019-11-24T00:00:00Z'),
        ),
      ).toEqual(['2019-11-21', '2019-11-22', '2019-11-23', '2019-11-24'])
    })

    it('should give a single day when the party starts and ends on it', () => {
      const day = new Date('2019-11-21T00:00:00Z')

      expect(eachPartyDay(day, day)).toEqual(['2019-11-21'])
    })

    it('should give no day when the end is before the start', () => {
      expect(
        eachPartyDay(
          new Date('2019-11-24T00:00:00Z'),
          new Date('2019-11-21T00:00:00Z'),
        ),
      ).toEqual([])
    })
  })

  describe('datetime fields', () => {
    it('should fill a field with the wall clock of the zone', () => {
      expect(
        toDateTimeField(new Date('2026-11-22T14:00:00.000Z'), 'Europe/Berlin'),
      ).toBe('2026-11-22T15:00')
    })

    it('should read a field in the zone, whatever zone the device is set to', () => {
      expect(
        fromDateTimeField('2026-11-22T15:00', 'Europe/Berlin').toISOString(),
      ).toBe('2026-11-22T14:00:00.000Z')
    })

    it.each(['', '2026-11-22', 'tomorrow'])(
      'should give an invalid date for %j',
      (value) => {
        expect(
          Number.isNaN(fromDateTimeField(value, 'Europe/Berlin').getTime()),
        ).toBe(true)
      },
    )
  })
})
