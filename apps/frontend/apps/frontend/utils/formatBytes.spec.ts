import { describe, expect, it } from 'vitest'
import formatBytes from './formatBytes'

// Intl may separate number and unit with a non-breaking space, which one depends on the ICU data
const format = (bytes: number, locale: string) =>
  formatBytes(bytes, locale).replace(/\s/gu, ' ')

describe('formatBytes', () => {
  it.each([
    [1_610_612_736, 'en', '1.5 GiB'],
    [1_610_612_736, 'de', '1,5 GiB'],
    [0, 'en', '0 B'],
    [1023, 'en', '1,023 B'],
    [1024, 'en', '1 KiB'],
    [1536, 'de', '1,5 KiB'],
    [5 * 1024 * 1024, 'en', '5 MiB'],
    [2 * 1024 ** 4, 'en', '2 TiB'],
    [3 * 1024 ** 5, 'en', '3,072 TiB'],
  ])('should format %i bytes in %s as %s', (bytes, locale, expected) => {
    expect(format(bytes, locale)).toBe(expected)
  })
})
