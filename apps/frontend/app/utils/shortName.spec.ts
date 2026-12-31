import { describe, expect, it } from 'vitest'
import shortName from './shortName'

describe('shortName', () => {
  it('should keep a name of up to 80 characters', () => {
    const name = 'a'.repeat(80)

    expect(shortName(name)).toBe(name)
  })

  it('should cut a longer name to 80 characters with an ellipsis', () => {
    const shown = shortName('a'.repeat(81))

    expect(shown).toBe(`${'a'.repeat(79)}…`)
    expect(shown).toHaveLength(80)
  })

  // A word cut right after a space would end in a space before the ellipsis.
  it('should drop the spaces before the ellipsis', () => {
    expect(shortName(`${'a'.repeat(77)}  ${'b'.repeat(10)}`)).toBe(
      `${'a'.repeat(77)}…`,
    )
  })
})
