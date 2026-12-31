import { describe, expect, it } from 'vitest'
import generatePassword, {
  PASSWORD_ALPHABET,
  PASSWORD_LENGTH,
} from './generatePassword'

describe('generatePassword', () => {
  it('makes 12 characters', () => {
    expect(PASSWORD_LENGTH).toBe(12)
    expect(generatePassword()).toHaveLength(12)
  })

  it('uses no look-alike characters', () => {
    const passwords = Array.from({ length: 200 }, () => generatePassword())

    for (const password of passwords) {
      expect(password).toMatch(/^[^0O1lI]+$/)
      for (const character of password) {
        expect(PASSWORD_ALPHABET).toContain(character)
      }
    }
  })

  it('differs from call to call', () => {
    expect(generatePassword()).not.toBe(generatePassword())
  })
})
