import { describe, expect, it } from 'vitest'
import markdownFactory from './markdownFactory'
import markdownHeadings, {
  markdownSections,
  withoutTitle,
} from './markdownHeadings'

const render = markdownFactory('http://api.test')

describe('markdownHeadings', () => {
  it('should find the headings of the given level with their ids', () => {
    const html = render(
      '# FAQ\n\n## Can I bring food?\nYes\n\n## Is there wifi?\nNo\n\n### Why not?\nBecause',
    )

    expect(markdownHeadings(html, 2)).toEqual([
      { id: 'can-i-bring-food-', html: 'Can I bring food?' },
      { id: 'is-there-wifi-', html: 'Is there wifi?' },
    ])
  })

  it('should keep the formatting inside a heading', () => {
    const html = render('## Is **smoking** allowed?')

    expect(markdownHeadings(html, 2)).toEqual([
      {
        id: 'is-smoking-allowed-',
        html: 'Is <strong>smoking</strong> allowed?',
      },
    ])
  })

  it('should give equal headings different ids', () => {
    const html = render('## Why?\n\n## Why?')

    const ids = markdownHeadings(html, 2).map((heading) => heading.id)
    expect(new Set(ids).size).toBe(2)
  })

  it('should find no headings in markdown without that level', () => {
    expect(markdownHeadings(render('# FAQ\n\nAsk the orga team'), 2)).toEqual(
      [],
    )
  })
})

describe('markdownSections', () => {
  it('should split the html at the headings of the given level', () => {
    const html = render(
      '# FAQ\n\nAsk us\n\n## Can I bring food?\nYes\n\n### Even pizza?\nSure\n\n## Is there wifi?\nNo',
    )

    expect(markdownSections(html, 2)).toEqual({
      intro: '<h1 id="faq">FAQ</h1>\n<p>Ask us</p>',
      sections: [
        {
          id: 'can-i-bring-food-',
          html: 'Can I bring food?',
          body: '<p>Yes</p>\n<h3 id="even-pizza-">Even pizza?</h3>\n<p>Sure</p>',
        },
        { id: 'is-there-wifi-', html: 'Is there wifi?', body: '<p>No</p>' },
      ],
    })
  })

  it('should return the whole html as the intro without such headings', () => {
    const html = render('# FAQ\n\nAsk the orga team')

    expect(markdownSections(html, 2)).toEqual({ intro: html, sections: [] })
  })

  it('should return an empty intro when the html starts with a heading', () => {
    const html = render('## Why?\nBecause')

    expect(markdownSections(html, 2).intro).toBe('')
  })
})

describe('withoutTitle', () => {
  it('should drop the first heading when it repeats the title', () => {
    const html = render('# FAQ\n\nAsk us\n\n## Is there wifi?\nNo')

    expect(withoutTitle(html, 'FAQ')).toBe(
      render('Ask us\n\n## Is there wifi?\nNo'),
    )
  })

  it('should compare the text of the heading, whatever its case or escaping', () => {
    const html = render('# c&c *Generals*\n\nInstall it')

    expect(withoutTitle(html, 'C&C Generals ')).toBe(render('Install it'))
  })

  it.each([
    ['another first heading', '# Welcome\n\nAsk us'],
    ['a heading below some text', 'Ask us\n\n# FAQ'],
    ['a second level heading', '## FAQ\n\nAsk us'],
    ['no heading', 'Ask us'],
  ])('should keep the html with %s', (_, markdown) => {
    const html = render(markdown)

    expect(withoutTitle(html, 'FAQ')).toBe(html)
  })
})
