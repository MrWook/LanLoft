import { describe, expect, it } from 'vitest'
import toExcerpt, { toPlainText } from './excerpt'

describe('toPlainText', () => {
  it('should drop emphasis, links and line markers', () => {
    expect(
      toPlainText('**Be** `kind`, see [the rules](https://x.test/r) now\n> ok'),
    ).toBe('Be kind, see the rules now ok')
  })
})

describe('toExcerpt', () => {
  it('should keep a short text as it is', () => {
    expect(toExcerpt('The Wi-Fi password', 'wi-fi', 80)).toBe(
      'The Wi-Fi password',
    )
  })

  it('should cut around the first match with ellipses', () => {
    const text = `${'a '.repeat(60)}needle${' b'.repeat(60)}`
    const excerpt = toExcerpt(text, 'NEEDLE', 40)
    expect(excerpt).toContain('needle')
    expect(excerpt?.startsWith('…')).toBe(true)
    expect(excerpt?.endsWith('…')).toBe(true)
    // the ellipses come on top of the length
    expect(excerpt?.length).toBeLessThanOrEqual(42)
  })

  it('should cut only the end for a match at the start', () => {
    const excerpt = toExcerpt(`needle ${'x'.repeat(200)}`, 'needle', 40)
    expect(excerpt?.startsWith('needle')).toBe(true)
    expect(excerpt?.endsWith('…')).toBe(true)
  })

  it('should answer null without a match', () => {
    expect(toExcerpt('nothing here', 'needle', 80)).toBeNull()
  })

  it('should find the match in the text without its markup', () => {
    expect(toExcerpt('**bold** and [link](http://x.y)', 'link', 80)).toBe(
      'bold and link',
    )
  })
})
