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
    expect(render('line1\nline2')).toBe('<p>line1<br />\nline2</p>')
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
    it('should load /static images from the api and resize them', () => {
      expect(render('![logo](/static/images/logo.png)')).toBe(
        '<p><img src="http://api.test/static/images/logo.png" alt="logo" width="50%" height="50%" /></p>',
      )
    })

    it('should keep external image urls', () => {
      expect(render('![logo](https://example.com/logo.png)')).toBe(
        '<p><img src="https://example.com/logo.png" alt="logo" width="50%" height="50%" /></p>',
      )
    })

    it('should escape attributes injected through the alt text', () => {
      const html = render('![a" onerror="alert(1)](/static/a.png)')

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

  it('should turn mailto links into a mail link', () => {
    expect(render('[mail us](mailto:info@example.com)')).toContain(
      '<a href="mailto:info@example.com">',
    )
  })
})
