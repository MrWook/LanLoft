import { Marked, type Tokens } from 'marked'
import xss from 'xss'

// siehe https://github.com/leizongmin/js-xss für options
const sanitizeInput = (text: string) =>
  xss(text, {
    onIgnoreTagAttr(tag, name, value) {
      if (name === 'id' && /^h\d$/.test(tag)) {
        return `id="${toHeadingId(value)}"`
      }
      return undefined // default behaviour
    },
  })

// allow only whitelisted chars, without double '-'
const toHeadingId = (text: string) =>
  text.replace(/[^a-z0-9äöüÄÖÜß]/gi, '-').replace(/(-)+/g, '-')

const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => htmlEscapes[char])

// `# Title {id}` sets the id of a heading, a syntax the content written for showdown uses
const customIdRegex = /\s*\{([^}]*)\}\s*$/

// Marked needs a space after the `#` of a heading, also where it interrupts a paragraph,
// while content written for showdown often has none. Fenced code stays as written.
const withHeadingSpaces = (markdown: string) => {
  let fence: string | undefined
  return markdown
    .split('\n')
    .map((line) => {
      const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line)
      if (fenceMatch) {
        if (!fence) {
          fence = fenceMatch[1]
        } else if (fenceMatch[1].startsWith(fence)) {
          fence = undefined
        }
        return line
      }
      return fence ? line : line.replace(/^( {0,3}#{1,6})(?=[^#\s])/, '$1 ')
    })
    .join('\n')
}

// The brackets of a raw html block are kept as placeholders while the markdown inside it is rendered.
// Escaping them as `&lt;`/`&gt;` right away would make marked escape them a second time (`&amp;lt;`)
const escapedLt = '\uE000'
const escapedGt = '\uE001'

const restoreEscapedHtml = (html: string) =>
  html.replace(/\uE000/g, '&lt;').replace(/\uE001/g, '&gt;')

// the start of an <https://…>, <ftp://…> or <name@example.com> link
const autoLinkRegex =
  /^<(?:(?:https?|ftp|dict):\/\/|(?:mailto:)?[-.\w]+@[-a-z0-9]+(?:\.[-a-z0-9]+)*\.[a-z]+>)/i

// <www.…> links, CommonMark autolinks need a scheme
const wwwLinkRegex = /^<(www\.[^'"<>\s]+)>/

export default function markdownFactory(api: string) {
  // the ids given in the current render, so equal headings get numbered ids
  const headingIds = new Map<string, number>()

  const uniqueHeadingId = (text: string) => {
    const id = toHeadingId(text.toLowerCase())
    const count = headingIds.get(id) ?? 0
    headingIds.set(id, count + 1)
    return count ? `${id}-${count}` : id
  }

  const marked: Marked = new Marked({
    gfm: true,
    // Parses line breaks as like GitHub does, without needing 2 spaces at the end of the line
    breaks: true,
    tokenizer: {
      // only the autolinks showdown accepted, e.g. `<javascript:…>` stays text instead of becoming a link
      autolink(src) {
        return autoLinkRegex.test(src) ? false : undefined
      },
      // bare urls stay text like with showdown, `undefined` keeps marked from falling back to its own tokenizer
      url() {
        return undefined
      },
    },
    renderer: {
      // Raw html is never rendered, it shows as text. The markdown inside a block of it still renders, like with showdown
      html({ text, block }: Tokens.HTML | Tokens.Tag): string {
        if (!block) {
          return escapeHtml(text)
        }
        const escaped = text.replace(/</g, escapedLt).replace(/>/g, escapedGt)
        return this.parser.parse(marked.lexer(escaped))
      },
      heading({ tokens, depth, text }) {
        let id = text
        const last = tokens.at(-1)
        const customId = customIdRegex.exec(text)
        if (customId && last?.type === 'text') {
          id = customId[1]
          last.text = last.text.replace(customIdRegex, '')
          last.raw = last.text
        }
        const content = this.parser.parseInline(tokens)
        return `<h${depth} id="${uniqueHeadingId(id)}">${content}</h${depth}>\n`
      },
      image({ href, title, text }) {
        // an upload of the API, stored without its url
        const src =
          href.startsWith('/static') || href.startsWith('/public/')
            ? `${api}${href}`
            : href
        const titleAttribute = title ? ` title="${escapeHtml(title)}"` : ''
        return `<img src="${escapeHtml(src)}" alt="${escapeHtml(text)}"${titleAttribute} width="50%" height="50%" />`
      },
      // xss would escape the <input> of a task list into visible text, so the box stays text like with showdown
      checkbox({ checked }) {
        return checked ? '[x] ' : '[ ] '
      },
    },
    extensions: [
      {
        name: 'wwwLink',
        level: 'inline',
        start: (src) => src.indexOf('<www.'),
        tokenizer(src) {
          const match = wwwLinkRegex.exec(src)
          return match
            ? { type: 'wwwLink', raw: match[0], text: match[1] }
            : undefined
        },
        renderer: ({ text }) =>
          `<a href="http://${escapeHtml(text)}">${escapeHtml(text)}</a>`,
      },
    ],
  })

  return (markdown: string) => {
    headingIds.clear()
    const source = withHeadingSpaces(markdown.replace(/[\uE000\uE001]/g, ''))
    const html = marked.parse(source, { async: false })
    return sanitizeInput(restoreEscapedHtml(html).trim())
  }
}
