import { describe, expect, it } from 'vitest'
import { excerptAround, plainChatText, splitByTerm } from './chatPlainText'

describe('chatPlainText', () => {
  it('turns mentions into names and line breaks into spaces', () => {
    const text = plainChatText(
      'hi <@2>\nand <@9>',
      (id) => (id === 2 ? 'Anna' : undefined),
      'unknown',
    )

    expect(text).toBe('hi @Anna and @unknown')
  })

  it('splits at the term whatever its case and escapes it', () => {
    expect(splitByTerm('A Foo (bar) foo', 'foo')).toEqual([
      { text: 'A ', isMatch: false },
      { text: 'Foo', isMatch: true },
      { text: ' (bar) ', isMatch: false },
      { text: 'foo', isMatch: true },
    ])
    expect(splitByTerm('a (b) c', '(b)')).toEqual([
      { text: 'a ', isMatch: false },
      { text: '(b)', isMatch: true },
      { text: ' c', isMatch: false },
    ])
  })

  it('keeps the first match inside the excerpt of a long text', () => {
    const text = `${'x'.repeat(200)} needle ${'y'.repeat(200)}`

    const excerpt = excerptAround(text, 'needle')

    expect(excerpt).toContain('needle')
    expect(excerpt.length).toBeLessThan(160)
    expect(excerpt.startsWith('…')).toBe(true)
  })
})
