import { describe, expect, it } from 'vitest'
import {
  createHeadingIdCounter,
  markdownHeadingSections,
  toHeadingId,
} from './headingIds'

const faq = [
  '# FAQ',
  '',
  '## Wi-Fi?',
  'The **password** is on the [router](http://router.test).',
  '',
  '## Wi-Fi?',
  '- first',
  '- second',
  '',
  '## Pause {break}',
  'Back soon',
].join('\n')

describe('toHeadingId', () => {
  it('should replace unsafe characters and collapse dashes', () => {
    expect(toHeadingId('a  b?!c')).toBe('a-b-c')
    expect(toHeadingId('Größe')).toBe('Größe')
  })
})

describe('createHeadingIdCounter', () => {
  it('should number equal headings and start over per counter', () => {
    const next = createHeadingIdCounter()

    expect([next('Wi-Fi'), next('Wi-Fi'), next('Wi-Fi')]).toEqual([
      'wi-fi',
      'wi-fi-1',
      'wi-fi-2',
    ])
    expect(createHeadingIdCounter()('Wi-Fi')).toBe('wi-fi')
  })
})

describe('markdownHeadingSections', () => {
  it('should give the ids the rendered headings get', () => {
    expect(markdownHeadingSections(faq, 2).map(({ id }) => id)).toEqual([
      'wi-fi-',
      'wi-fi-1',
      'break',
    ])
  })

  it('should return plain titles without the custom id', () => {
    expect(markdownHeadingSections(faq, 2).map(({ title }) => title)).toEqual([
      'Wi-Fi?',
      'Wi-Fi?',
      'Pause',
    ])
  })

  it('should return plain bodies up to the next heading', () => {
    expect(markdownHeadingSections(faq, 2).map(({ body }) => body)).toEqual([
      'The password is on the router.',
      'first\nsecond',
      'Back soon',
    ])
  })

  it('should count headings of other depths for the ids', () => {
    const sections = markdownHeadingSections(
      '# Wi-Fi?\n\n## Wi-Fi?\ntext\n\n### Sub\nmore',
      2,
    )

    expect(sections).toEqual([
      { id: 'wi-fi-1', title: 'Wi-Fi?', body: 'text\nmore' },
    ])
  })
})
