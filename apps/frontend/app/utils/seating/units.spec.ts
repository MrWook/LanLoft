import { describe, expect, it } from 'vitest'
import { parseWholeNumber, parseMeters, toCentimeters } from './units'

describe('units', () => {
  it.each([
    ['12', 12],
    ['19.6', 19.6],
    [' 7.0 ', 7],
    [19.6, 19.6],
    ['12.05', null],
    ['-3', null],
    ['', null],
    ['abc', null],
  ])('should read %j as meters with at most one decimal', (value, meters) => {
    expect(parseMeters(value)).toBe(meters)
  })

  it('should turn meters into whole centimeters', () => {
    expect(toCentimeters(19.6)).toBe(1960)
    expect(toCentimeters(0.3)).toBe(30)
  })

  it.each([
    ['180', 180],
    [80, 80],
    ['18.5', null],
    ['', null],
    ['-10', null],
  ])('should read %j as a whole number', (value, centimeters) => {
    expect(parseWholeNumber(value)).toBe(centimeters)
  })
})
