import { describe, expect, it } from 'vitest'
import pathWithoutLocale from './pathWithoutLocale'

describe('pathWithoutLocale', () => {
  it.each([
    ['/en/admin/users', '/admin/users'],
    ['/en', '/'],
    ['/en/', '/'],
    ['/de/profile', '/profile'],
    ['/admin/users', '/admin/users'],
    ['/', '/'],
    // a page whose first segment only starts like a locale keeps it
    ['/entrance', '/entrance'],
  ])('should turn %s into %s', (path, expected) => {
    expect(pathWithoutLocale(path, ['de', 'en'])).toBe(expected)
  })
})
