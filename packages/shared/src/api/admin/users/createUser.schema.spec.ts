import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { usernameTypebox } from './createUser.schema'

describe('usernameTypebox', () => {
  it.each(['Max', 'Max Power', 'Ünal', 'Ｍａｘ', ' Max '])(
    'takes %j',
    (name) => {
      expect(Value.Check(usernameTypebox, name)).toBe(true)
    },
  )

  it.each([
    ['blank', '   '],
    ['a zero-width space', 'Ma​x'],
    ['a zero-width joiner alone', '‍'],
    ['a direction mark', '‮Max'],
    ['a soft hyphen', 'Ma­x'],
    ['a line break', 'Max\nPower'],
    ['a line separator', 'Max '],
    ['a control character', 'Max\u0007'],
  ])('refuses a name with %s', (_name, name) => {
    expect(Value.Check(usernameTypebox, name)).toBe(false)
  })
})
