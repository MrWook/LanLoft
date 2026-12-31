import { describe, expect, it } from 'vitest'
import {
  OFFLINE_URL_PATTERN,
  isOfflinePath,
  toUrlAlternative,
} from './offlinePaths'

describe('offlinePaths', () => {
  it('matches the info pages', () => {
    for (const path of [
      '/general/rules',
      '/general/faq',
      '/gaming/timetable',
      '/general/seating',
      '/general/attendees',
      '/general/downloads',
      '/gaming/server',
      '/gaming/gameInformation',
      '/general/rules/',
    ]) {
      expect(isOfflinePath(path), path).toBe(true)
    }
  })

  it('matches a game guide', () => {
    expect(isOfflinePath('/gaming/gameInformation/42')).toBe(true)
  })

  it('matches the poll', () => {
    expect(isOfflinePath('/general/poll')).toBe(true)
  })

  it('matches no admin page', () => {
    expect(isOfflinePath('/admin/games')).toBe(false)
    expect(isOfflinePath('/admin/general/rules')).toBe(false)
  })

  it('matches no order page', () => {
    expect(isOfflinePath('/general/orders')).toBe(false)
    expect(isOfflinePath('/general/rules-extra')).toBe(false)
  })

  it('matches the absolute URL of a page with a query for the worker', () => {
    expect(OFFLINE_URL_PATTERN.test('https://lan.example/general/rules')).toBe(
      true,
    )
    expect(
      OFFLINE_URL_PATTERN.test('https://lan.example/general/poll?x=1'),
    ).toBe(true)
    expect(
      OFFLINE_URL_PATTERN.test('https://lan.example/admin/general/rules'),
    ).toBe(false)
    expect(OFFLINE_URL_PATTERN.test('https://lan.example/general/orders')).toBe(
      false,
    )
  })

  it('derives the alternative of an anchored pattern', () => {
    expect(toUrlAlternative(/^\/a\/b$/)).toBe('\\/a\\/b')
  })

  it('refuses a pattern without both anchors', () => {
    expect(() => toUrlAlternative(/\/a\/b$/)).toThrow('needs both anchors')
    expect(() => toUrlAlternative(/^\/a\/b/)).toThrow('needs both anchors')
  })
})
