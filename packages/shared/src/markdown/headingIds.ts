import { Marked, type Token, type Tokens } from 'marked'

// allow only whitelisted chars, without double '-'
export const toHeadingId = (text: string) =>
  text.replace(/[^a-z0-9äöüÄÖÜß]/gi, '-').replace(/(-)+/g, '-')

// `# Title {id}` sets the id of a heading
export const HEADING_CUSTOM_ID_REGEX = /\s*\{([^}]*)\}\s*$/

// the ids given in one render, so equal headings get numbered ids
export const createHeadingIdCounter = () => {
  const headingIds = new Map<string, number>()

  return (text: string) => {
    const id = toHeadingId(text.toLowerCase())
    const count = headingIds.get(id) ?? 0
    headingIds.set(id, count + 1)
    // the sanitizer of the page collapses double dashes, so the id does it here too
    return count ? toHeadingId(`${id}-${count}`) : id
  }
}

// the text of a token without its markup, nested tokens included
const plainText = (token: Token): string => {
  if ('tokens' in token && token.tokens) {
    return token.tokens.map(plainText).join('')
  }
  if (token.type === 'list') {
    return (token as Tokens.List).items.map(plainText).join('\n')
  }
  if (token.type === 'table') {
    const table = token as Tokens.Table
    return [table.header, ...table.rows]
      .flat()
      .map((cell) => cell.tokens.map(plainText).join(''))
      .join(' ')
  }
  if (token.type === 'br') {
    return '\n'
  }
  if ('text' in token && typeof token.text === 'string') {
    return token.text
  }
  return ''
}

export const markdownHeadingSections = (markdown: string, level: number) => {
  const tokens = new Marked({ gfm: true, breaks: true }).lexer(markdown)
  const nextHeadingId = createHeadingIdCounter()
  const sections: { id: string; title: string; body: string }[] = []
  let bodyParts: string[] | undefined

  const closeSection = () => {
    const section = sections.at(-1)
    if (section && bodyParts) {
      section.body = bodyParts.filter(Boolean).join('\n')
    }
    bodyParts = undefined
  }

  for (const token of tokens) {
    if (token.type !== 'heading') {
      bodyParts?.push(plainText(token).trim())
      continue
    }
    const heading = token as Tokens.Heading
    const customId = HEADING_CUSTOM_ID_REGEX.exec(heading.text)
    // every heading takes its id in document order, like the renderer gives them
    const id = nextHeadingId(customId ? customId[1] : heading.text)
    if (heading.depth <= level) {
      closeSection()
    }
    if (heading.depth === level) {
      const title = plainText(heading).replace(HEADING_CUSTOM_ID_REGEX, '')
      sections.push({ id, title: title.trim(), body: '' })
      bodyParts = []
    }
  }
  closeSection()

  return sections
}
