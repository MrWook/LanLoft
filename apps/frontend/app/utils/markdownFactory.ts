import {
  Marked,
  type Token,
  type TokenizerAndRendererExtension,
  type Tokens,
} from 'marked'
import xss, { type IWhiteList } from 'xss'
import {
  createHeadingIdCounter,
  HEADING_CUSTOM_ID_REGEX,
  toHeadingId,
} from '@repo/shared/src/markdown/headingIds'

export interface ChatMarkdownOptions {
  readonly nicknameOf: (userId: number) => string | undefined
  readonly viewerId: number | null
  // shown after the @ for an id without a nickname, an i18n text of the caller
  readonly unknownName: string
}

// xss is CommonJS and hangs its helpers on the function it exports, which is all the server build can read of an
// external CommonJS module, as it has no named exports there. The typings declare the helpers as named exports only.
const hasDefaultWhiteList = (
  filter: typeof xss,
): filter is typeof xss & { getDefaultWhiteList: () => IWhiteList } =>
  'getDefaultWhiteList' in filter &&
  typeof filter.getDefaultWhiteList === 'function'

const getDefaultWhiteList = (): IWhiteList => {
  if (!hasDefaultWhiteList(xss)) {
    throw new Error('The xss package no longer has getDefaultWhiteList')
  }
  return xss.getDefaultWhiteList()
}

const MENTION_CLASS = 'chat-mention'
const MENTION_SELF_CLASS = 'chat-mention chat-mention--self'

// siehe https://github.com/leizongmin/js-xss für options
const sanitizeInput = (text: string, isChat: boolean) =>
  xss(text, {
    // a span exists only for the mention chips, never for typed html
    whiteList: isChat
      ? {
          ...getDefaultWhiteList(),
          span: ['class', 'data-user-id'],
        }
      : getDefaultWhiteList(),
    onTagAttr(tag, name, value) {
      if (tag !== 'span') {
        return undefined // default behaviour
      }
      // only the values the mention renderer writes survive, anything else is dropped
      const isAllowed =
        (name === 'class' &&
          (value === MENTION_CLASS || value === MENTION_SELF_CLASS)) ||
        (name === 'data-user-id' && /^\d+$/.test(value))
      return isAllowed ? `${name}="${value}"` : ''
    },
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
// The generic token of the extensions has a type too, so the type alone doesn't make a token a text token.
const isTextToken = (token: Token | undefined): token is Tokens.Text =>
  token?.type === 'text' && 'text' in token

const autoLinkRegex =
  /^<(?:(?:https?|ftp|dict):\/\/|(?:mailto:)?[-.\w]+@[-a-z0-9]+(?:\.[-a-z0-9]+)*\.[a-z]+>)/i

// a mention token, digits only: <@123>
const mentionRegex = /^<@(\d+)>/

// <www.…> links, CommonMark autolinks need a scheme
const wwwLinkRegex = /^<(www\.[^'"<>\s]+)>/

// extensions run before the built-in html and autolink tokenizers, so <@123> never reaches them
const mentionExtension = (
  chat: ChatMarkdownOptions,
): TokenizerAndRendererExtension => ({
  name: 'chatMention',
  level: 'inline',
  start: (src) => src.indexOf('<@'),
  tokenizer(src) {
    const match = mentionRegex.exec(src)
    return match
      ? { type: 'chatMention', raw: match[0], text: match[1] }
      : undefined
  },
  renderer: (token) => {
    // the id is parsed to an integer, so no typed text reaches the attribute
    const userId = Number.parseInt(String(token.text), 10)
    const nickname = chat.nicknameOf(userId) ?? chat.unknownName
    const cssClass =
      userId === chat.viewerId ? MENTION_SELF_CLASS : MENTION_CLASS
    return `<span class="${cssClass}" data-user-id="${userId}">@${escapeHtml(nickname)}</span>`
  },
})

export default function markdownFactory(
  api: string,
  options?: { readonly chat?: ChatMarkdownOptions },
): (markdown: string) => string {
  const chat = options?.chat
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
        if (customId && isTextToken(last)) {
          id = customId[1]
          last.text = last.text.replace(HEADING_CUSTOM_ID_REGEX, '')
          last.raw = last.text
        }
        const content = this.parser.parseInline(tokens)
        return `<h${depth} id="${uniqueHeadingId(id)}">${content}</h${depth}>\n`
      },
      image({ href, title, text }) {
        if (chat) {
          // chat shows no images, the link leaves the choice to open it; the sanitizer drops an unsafe href
          const label = text === '' ? href : text
          return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
        }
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
      ...(chat ? [mentionExtension(chat)] : []),
    ],
  })

  return (markdown: string) => {
    uniqueHeadingId = createHeadingIdCounter()
    return sanitizeInput(
      marked.parse(markdown, { async: false }).trim(),
      chat !== undefined,
    )
  }
}
