import { describe, expect, it } from 'vitest'
import isCountedRange from './isCountedRange'

describe('isCountedRange', () => {
  it('counts no Range', () => {
    expect(isCountedRange(undefined)).toBe(true)
  })

  it('counts bytes=0-', () => {
    expect(isCountedRange('bytes=0-')).toBe(true)
  })

  it('counts bytes=0-499', () => {
    expect(isCountedRange('bytes=0-499')).toBe(true)
  })

  it('does not count bytes=500-', () => {
    expect(isCountedRange('bytes=500-')).toBe(false)
  })

  it('does not count a suffix range', () => {
    expect(isCountedRange('bytes=-500')).toBe(false)
  })
})
