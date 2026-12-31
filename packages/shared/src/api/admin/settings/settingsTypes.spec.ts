import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import {
  customPanelId,
  isCustomPanel,
  OPENING_HOURS_PATTERN,
  openingHoursOverlap,
  parseOpeningHours,
} from './settingsTypes'
import { editableSettingsTypebox } from './editSettings.schema'

// AJV compiles the pattern with the unicode flag
const isValid = (shopOpeningHours: string) =>
  new RegExp(OPENING_HOURS_PATTERN, 'u').test(shopOpeningHours)

describe('parseOpeningHours', () => {
  it('reads the windows in order', () => {
    expect(parseOpeningHours('10:00-12:00,18:00-02:00')).toEqual([
      { from: '10:00', until: '12:00' },
      { from: '18:00', until: '02:00' },
    ])
  })

  it('reads no window from an empty value', () => {
    expect(parseOpeningHours('')).toEqual([])
  })
})

describe('openingHoursOverlap', () => {
  it('accepts windows apart or touching', () => {
    expect(
      openingHoursOverlap(parseOpeningHours('10:00-12:00,12:00-14:00')),
    ).toBe(false)
  })

  it('refuses overlapping windows', () => {
    expect(
      openingHoursOverlap(parseOpeningHours('10:00-13:00,12:00-14:00')),
    ).toBe(true)
  })

  it('refuses windows overlapping across midnight', () => {
    expect(
      openingHoursOverlap(parseOpeningHours('22:00-02:00,01:00-03:00')),
    ).toBe(true)
  })

  it('accepts a window across midnight next to another', () => {
    expect(
      openingHoursOverlap(parseOpeningHours('22:00-02:00,02:00-10:00')),
    ).toBe(false)
  })
})

describe('OPENING_HOURS_PATTERN', () => {
  it('accepts empty, one window and several windows', () => {
    expect(isValid('')).toBe(true)
    expect(isValid('10:00-12:00')).toBe(true)
    expect(isValid('18:00-02:00,10:00-12:00')).toBe(true)
  })

  it('refuses 25:00', () => {
    expect(isValid('10:00-25:00')).toBe(false)
  })

  it('refuses a window with the same start and end', () => {
    expect(isValid('10:00-10:00')).toBe(false)
    expect(isValid('08:00-09:00,10:00-10:00')).toBe(false)
  })

  it('refuses unreadable values', () => {
    expect(isValid('10:00')).toBe(false)
    expect(isValid('10:00-12:00,')).toBe(false)
  })
})

describe('custom panels in the screenPanels setting', () => {
  const isAccepted = (screenPanels: string) =>
    Value.Check(editableSettingsTypebox, { screenPanels })

  it('accepts custom:12 in screenPanels', () => {
    expect(isAccepted('nowNext,custom:12,qrCode')).toBe(true)
  })

  it('refuses custom:abc', () => {
    expect(isAccepted('custom:abc')).toBe(false)
  })

  it('reads the id of a custom panel', () => {
    expect(isCustomPanel('custom:12')).toBe(true)
    expect(isCustomPanel('nowNext')).toBe(false)
    expect(customPanelId('custom:12')).toBe(12)
  })
})

describe('timetableShowTournaments', () => {
  const isAccepted = (timetableShowTournaments: string) =>
    Value.Check(editableSettingsTypebox, { timetableShowTournaments })

  it('accepts the flag', () => {
    expect(isAccepted('true')).toBe(true)
    expect(isAccepted('false')).toBe(true)
  })

  it('refuses anything else', () => {
    expect(isAccepted('yes')).toBe(false)
  })
})
