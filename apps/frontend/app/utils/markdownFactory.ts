import { Marked, type Tokens } from 'marked'
import xss from 'xss'
import {
  createHeadingIdCounter,
  HEADING_CUSTOM_ID_REGEX,
  toHeadingId,
} from '@repo/shared/src/markdown/headingIds'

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

const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => htmlEscapes[char])

// the start of an <https://…>, <ftp://…> or <name@example.com> link
const autoLinkRegex =
  /^<(?:(?:https?|ftp|dict):\/\/|(?:mailto:)?[-.\w]+@[-a-z0-9]+(?:\.[-a-z0-9]+)*\.[a-z]+>)/i

// <www.…> links, CommonMark autolinks need a scheme
const wwwLinkRegex = /^<(www\.[^'"<>\s]+)>/

export default function markdownFactory(api: string) {
  let uniqueHeadingId = createHeadingIdCounter()

  const marked = new Marked({
    gfm: true,
    // Parses line breaks as like GitHub does, without needing 2 spaces at the end of the line
    breaks: true,
    tokenizer: {
      // only whitelisted autolinks, e.g. `<javascript:…>` stays text instead of becoming a link
      autolink(src) {
        return autoLinkRegex.test(src) ? false : undefined
      },
    },
    renderer: {
      // raw html is never rendered, it shows as text
      html({ text, block }) {
        return block ? `<p>${escapeHtml(text.trim())}</p>\n` : escapeHtml(text)
      },
      heading({ tokens, depth, text }) {
        let id = text
        const last = tokens.at(-1)
        const customId = HEADING_CUSTOM_ID_REGEX.exec(text)
        if (customId && last?.type === 'text') {
          id = customId[1]
          // the generic token of the extensions has a type too, so the check alone doesn't narrow to a text token
          const textToken = last as Tokens.Text
          textToken.text = textToken.text.replace(HEADING_CUSTOM_ID_REGEX, '')
          textToken.raw = textToken.text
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
      // xss would escape the <input> of a task list into visible markup, so the box stays plain text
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
        renderer: (token) => {
          const text = escapeHtml(String(token.text))
          return `<a href="http://${text}">${text}</a>`
        },
      },
    ],
  })

  return (markdown: string) => {
    uniqueHeadingId = createHeadingIdCounter()
    return sanitizeInput(marked.parse(markdown, { async: false }).trim())
  }
}
