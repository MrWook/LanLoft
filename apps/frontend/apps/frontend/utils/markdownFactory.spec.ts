import { describe, expect, it } from 'vitest'
import markdownFactory from './markdownFactory'

const render = markdownFactory('http://api.test')

describe('markdownFactory', () => {
  it('should render basic markdown', () => {
    expect(render('**bold** and ~~gone~~')).toBe(
      '<p><strong>bold</strong> and <del>gone</del></p>',
    )
  })

  it('should treat single line breaks as breaks', () => {
    expect(render('line1\nline2')).toBe('<p>line1<br>line2</p>')
  })

  it('should render tables', () => {
    const html = render('| a | b |\n|---|---|\n| 1 | 2 |')

    expect(html).toContain('<table>')
    expect(html).toContain('<th>a</th>')
    expect(html).toContain('<td>2</td>')
  })

  describe('html', () => {
    it.each([
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '<a href="javascript:alert(1)">x</a>',
    ])('should escape raw html %s', (markdown) => {
      const html = render(markdown)

      expect(html).not.toMatch(/<(script|img|a)\b/)
      expect(html).toContain('&lt;')
    })

    it.each([
      ['use `<div>` here', '<p>use <code>&lt;div&gt;</code> here</p>'],
      [
        '```\n<b>bold</b>\n```',
        '<pre><code>&lt;b&gt;bold&lt;/b&gt;\n</code></pre>',
      ],
      ['`a &lt; b`', '<p><code>a &amp;lt; b</code></p>'],
    ])('should show code %j as written', (markdown, html) => {
      expect(render(markdown)).toBe(html)
    })

    it.each([
      [
        '<https://example.com>',
        '<p><a href="https://example.com">https://example.com</a></p>',
      ],
      [
        '<www.example.com>',
        '<p><a href="http://www.example.com">www.example.com</a></p>',
      ],
    ])('should turn %s into a link', (markdown, html) => {
      expect(render(markdown)).toBe(html)
    })

    it.each([
      [
        '<<img src=x onerror=alert(1)>>',
        '<p>&lt;&lt;img src=x onerror=alert(1)&gt;&gt;</p>',
      ],
      [
        '<https://x<script>alert(1)</script>',
        '<p>&lt;https://x&lt;script&gt;alert(1)&lt;/script&gt;</p>',
      ],
    ])('should escape html hidden behind another < in %s', (markdown, html) => {
      expect(render(markdown)).toBe(html)
    })

    it.each(['<javascript:alert(1)>', '<https://x" onclick="alert(1)>'])(
      'should escape %s instead of linking it',
      (markdown) => {
        const html = render(markdown)

        expect(html).not.toMatch(/<a\b/)
        expect(html).not.toContain('onclick="')
        expect(html).toMatch(/^<p>&lt;.*&gt;<\/p>$/)
      },
    )

    it('should escape single angle brackets in text', () => {
      expect(render('a < b and c > d')).toBe('<p>a &lt; b and c &gt; d</p>')
    })

    it.each([
      '[click](javascript:alert(1))',
      '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
    ])('should remove unsafe link targets of %s', (markdown) => {
      expect(render(markdown)).toBe('<p><a href>click</a></p>')
    })

    it('should keep safe links', () => {
      expect(render('[LanLoft](https://example.com "title")')).toBe(
        '<p><a href="https://example.com" title="title">LanLoft</a></p>',
      )
    })
  })

  describe('images', () => {
    it('should load /public images from the api and resize them', () => {
      expect(render('![logo](/public/files/logo.png)')).toBe(
        '<p><img src="http://api.test/public/files/logo.png" alt="logo" width="50%" height="50%" /></p>',
      )
    })

    it('should load /static images from the api and resize them', () => {
      expect(render('![logo](/static/images/logo.png)')).toBe(
        '<p><img src="http://api.test/static/images/logo.png" alt="logo" width="50%" height="50%" /></p>',
      )
    })

    it.each([
      ['$&', '$&amp;'],
      ["$'", "$'"],
    ])('should keep %s in a /public image url', (part, escaped) => {
      expect(render(`![logo](/public/files/${part}.png)`)).toBe(
        `<p><img src="http://api.test/public/files/${escaped}.png" alt="logo" width="50%" height="50%" /></p>`,
      )
    })

    it('should keep external image urls', () => {
      expect(render('![logo](https://example.com/logo.png)')).toBe(
        '<p><img src="https://example.com/logo.png" alt="logo" width="50%" height="50%" /></p>',
      )
    })

    it('should escape attributes injected through the alt text', () => {
      const html = render('![a" onerror="alert(1)](/public/files/a.png)')

      expect(html).not.toContain('onerror="')
    })
  })

  describe('headers', () => {
    it('should generate an id from the header text', () => {
      expect(render('# Hello World')).toBe(
        '<h1 id="hello-world">Hello World</h1>',
      )
    })

    it('should use a custom id', () => {
      expect(render('## Rules {rules}')).toBe('<h2 id="rules">Rules</h2>')
    })

    it('should replace unsafe characters of a custom id', () => {
      expect(render('# Title {x" onmouseover="alert(1)}')).toBe(
        '<h1 id="x-onmouseover-alert-1-">Title</h1>',
      )
    })
  })

  // content written for showdown has to render the same with any other parser
  describe('compatibility', () => {
    it('should accept a heading without a space after the #', () => {
      expect(render('#FAQ')).toBe('<h1 id="faq">FAQ</h1>')
    })

    it('should accept a heading without a space right below a line', () => {
      expect(render('Intro\n##Q1\nA1')).toBe(
        '<p>Intro</p>\n<h2 id="q1">Q1</h2>\n<p>A1</p>',
      )
    })

    it('should keep a # without a space in code as written', () => {
      expect(render('```\n#x\n```')).toBe('<pre><code>#x\n</code></pre>')
    })

    it('should render the markdown inside a raw html block', () => {
      expect(render('<div>\n**bold**\nline2\n</div>')).toBe(
        '<p>&lt;div&gt;<br><strong>bold</strong><br>line2<br>&lt;/div&gt;</p>',
      )
    })

    it('should find a heading inside a raw html block', () => {
      expect(render('<center>\n# Title\n</center>')).toContain(
        '<h1 id="title">Title</h1>',
      )
    })

    it('should lowercase a custom id', () => {
      expect(render('# A {MyId}')).toBe('<h1 id="myid">A</h1>')
    })

    it('should give equal headings numbered ids', () => {
      expect(render('## Why?\n\n## Why?')).toMatch(
        /^<h2 id="why-">Why\?<\/h2>\n?<h2 id="why-1">Why\?<\/h2>$/,
      )
    })

    it('should keep umlauts and replace quotes in ids', () => {
      expect(render(`## Ä "quote" it's`)).toMatch(/^<h2 id="ä-quote-it-s">/)
    })

    it('should not linkify bare urls', () => {
      expect(render('see https://example.com')).toBe(
        '<p>see https://example.com</p>',
      )
    })

    it('should show task list boxes as text', () => {
      const html = render('- [ ] task')

      expect(html).toContain('[ ] task')
      expect(html).not.toMatch(/&lt;input|<input/)
    })

    it('should show a raw html block as a paragraph of text', () => {
      expect(render('a\n\n<div>x</div>')).toBe(
        '<p>a</p>\n<p>&lt;div&gt;x&lt;/div&gt;</p>',
      )
    })

    it('should keep the html of headings findable by markdownHeadings', () => {
      expect(render('## Is **smoking** allowed?')).toBe(
        '<h2 id="is-smoking-allowed-">Is <strong>smoking</strong> allowed?</h2>',
      )
    })
  })

  it('should turn mailto links into a mail link', () => {
    expect(render('[mail us](mailto:info@example.com)')).toBe(
      '<p><a href="mailto:info@example.com">mail us</a></p>',
    )
  })

  it('should turn an email address in <> into a mail link', () => {
    expect(render('<info@example.com>')).toBe(
      '<p><a href="mailto:info@example.com">info@example.com</a></p>',
    )
  })
})
