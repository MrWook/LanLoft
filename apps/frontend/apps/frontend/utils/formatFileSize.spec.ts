import { describe, expect, it } from 'vitest'
import formatFileSize from './formatFileSize'

// Intl separates some units with a non-breaking space (e.g. German gigabytes), which one depends on the ICU data
const format = (bytes: number, locale: string) =>
  formatFileSize(bytes, locale).replace(/\s/gu, ' ')

describe('formatFileSize', () => {
  it.each([
    [0, '0 Byte'],
    [999, '999 Byte'],
    [1000, '1 kB'],
    [1500, '1,5 kB'],
    [12_345_678, '12,3 MB'],
    [5_000_000, '5 MB'],
    [1_250_000_000, '1,3 GB'],
    [2_000_000_000_000, '2 TB'],
    [3_000_000_000_000_000, '3.000 TB'],
  ])('should format %i bytes as %s in German', (bytes, expected) => {
    expect(format(bytes, 'de')).toBe(expected)
  })

  it.each([
    [999, '999 byte'],
    [1500, '1.5 kB'],
    [12_345_678, '12.3 MB'],
  ])('should format %i bytes as %s in English', (bytes, expected) => {
    expect(format(bytes, 'en')).toBe(expected)
  })
})
