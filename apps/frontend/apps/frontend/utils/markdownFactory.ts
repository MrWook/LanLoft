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

// The heading tokenizer of marked needs a space after the `#`, content written for showdown often has none
const headingRegex = /^ {0,3}(#{1,6})(?!#)([^\n]*)(?:\n+|$)/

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

  const marked = new Marked({
    gfm: true,
    // Parses line breaks as like GitHub does, without needing 2 spaces at the end of the line
    breaks: true,
    tokenizer: {
      heading(src) {
        const match = headingRegex.exec(src)
        if (!match) {
          return undefined
        }
        const text = match[2].replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim()
        return {
          type: 'heading',
          raw: match[0],
          depth: match[1].length,
          text,
          tokens: this.lexer.inline(text),
        }
      },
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
      // raw html is never rendered, it shows as text
      html({ text, block }: Tokens.HTML | Tokens.Tag) {
        return block ? `<p>${escapeHtml(text.trim())}</p>\n` : escapeHtml(text)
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
    return sanitizeInput(marked.parse(markdown, { async: false }).trim())
  }
}
