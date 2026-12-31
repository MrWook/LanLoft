import { describe, expect, it } from 'vitest'
import emptyToNull from './emptyToNull'

describe('emptyToNull', () => {
  it.each([
    ['an empty text', ''],
    ['a text of spaces only', '   \n\t'],
  ])('should turn %s into null', (_name, text) => {
    expect(emptyToNull(text)).toBeNull()
  })

  it('should trim a text with content', () => {
    expect(emptyToNull('  blue cable  ')).toBe('blue cable')
  })
})
