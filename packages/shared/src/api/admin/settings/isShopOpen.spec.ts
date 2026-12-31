import { describe, expect, it } from 'vitest'
import isShopOpen, { nextWindowStart } from './isShopOpen'

const ZONE = 'Europe/Berlin'
const openAt = (shopOpeningHours: string, iso: string, shopClosed = false) =>
  isShopOpen({ shopClosed, shopOpeningHours }, new Date(iso), ZONE)

// Berlin is UTC+1 in winter and UTC+2 in summer
describe('isShopOpen', () => {
  it('is closed while the switch is on', () => {
    expect(openAt('', '2026-12-01T12:00:00Z', true)).toBe(false)
    expect(openAt('10:00-18:00', '2026-12-01T12:00:00Z', true)).toBe(false)
  })

  it('is open without opening hours', () => {
    expect(openAt('', '2026-12-01T03:00:00Z')).toBe(true)
  })

  it('is open inside one of two windows', () => {
    const hours = '10:00-12:00,18:00-22:00'

    expect(openAt(hours, '2026-12-01T10:30:00Z')).toBe(true)
    expect(openAt(hours, '2026-12-01T18:30:00Z')).toBe(true)
  })

  it('is open at the start of a window and closed at its end', () => {
    expect(openAt('10:00-12:00', '2026-12-01T09:00:00Z')).toBe(true)
    expect(openAt('10:00-12:00', '2026-12-01T11:00:00Z')).toBe(false)
  })

  it('is open across midnight', () => {
    // 01:30 and 02:00 in Berlin
    expect(openAt('18:00-02:00', '2026-12-02T00:30:00Z')).toBe(true)
    expect(openAt('18:00-02:00', '2026-12-02T01:00:00Z')).toBe(false)
    expect(openAt('18:00-02:00', '2026-12-01T20:00:00Z')).toBe(true)
  })

  it('is closed outside every window', () => {
    expect(openAt('10:00-12:00,18:00-22:00', '2026-12-01T14:00:00Z')).toBe(
      false,
    )
  })

  it('keeps the window on wall-clock time across the DST change', () => {
    // 2026-03-29 is the day Berlin moves from UTC+1 to UTC+2 at 02:00
    expect(openAt('18:00-02:00', '2026-03-29T00:30:00Z')).toBe(true)
    expect(openAt('18:00-02:00', '2026-03-29T00:59:00Z')).toBe(true)
    // the clock jumps from 02:00 to 03:00, so the window has ended
    expect(openAt('18:00-02:00', '2026-03-29T01:00:00Z')).toBe(false)
    expect(openAt('10:00-12:00', '2026-03-29T07:59:00Z')).toBe(false)
    expect(openAt('10:00-12:00', '2026-03-29T08:00:00Z')).toBe(true)
    expect(openAt('10:00-12:00', '2026-03-29T09:59:00Z')).toBe(true)
    expect(openAt('10:00-12:00', '2026-03-29T10:00:00Z')).toBe(false)
  })

  it('keeps the window on wall-clock time on the night the clock falls back', () => {
    // 2026-10-25 is the day Berlin moves from UTC+2 to UTC+1 at 03:00, so 02:30 happens twice
    expect(openAt('18:00-04:00', '2026-10-24T22:30:00Z')).toBe(true)
    expect(openAt('18:00-04:00', '2026-10-25T01:30:00Z')).toBe(true)
    expect(openAt('18:00-04:00', '2026-10-25T02:59:00Z')).toBe(true)
    // 04:00 in Berlin, now UTC+1
    expect(openAt('18:00-04:00', '2026-10-25T03:00:00Z')).toBe(false)
    expect(openAt('10:00-12:00', '2026-10-25T08:59:00Z')).toBe(false)
    expect(openAt('10:00-12:00', '2026-10-25T09:00:00Z')).toBe(true)
  })
})

describe('nextWindowStart', () => {
  it('finds the next window start', () => {
    const next = nextWindowStart(
      '10:00-12:00,18:00-22:00',
      new Date('2026-12-01T12:00:00Z'),
      ZONE,
    )

    expect(next?.toISOString()).toBe('2026-12-01T17:00:00.000Z')
  })

  it('finds the first window of the next day', () => {
    const next = nextWindowStart(
      '10:00-12:00,18:00-22:00',
      new Date('2026-12-01T21:30:00Z'),
      ZONE,
    )

    expect(next?.toISOString()).toBe('2026-12-02T09:00:00.000Z')
  })

  it('is null without opening hours', () => {
    expect(nextWindowStart('', new Date('2026-12-01T12:00:00Z'), ZONE)).toBe(
      null,
    )
  })

  it('keeps the wall-clock start across the DST changes', () => {
    const spring = nextWindowStart(
      '10:00-12:00',
      new Date('2026-03-28T12:00:00Z'),
      ZONE,
    )
    const autumn = nextWindowStart(
      '10:00-12:00',
      new Date('2026-10-24T12:00:00Z'),
      ZONE,
    )

    // 10:00 in Berlin is UTC+2 after the spring change and UTC+1 after the autumn one
    expect(spring?.toISOString()).toBe('2026-03-29T08:00:00.000Z')
    expect(autumn?.toISOString()).toBe('2026-10-25T09:00:00.000Z')
  })
})
