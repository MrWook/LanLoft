import { CHAT_MENTION_PATTERN } from '@repo/shared/src/api/general/chat/chat.schema'

export interface TextPart {
  text: string
  isMatch: boolean
}

const EXCERPT_BEFORE = 30
const EXCERPT_AFTER = 90

// The body of a chat message as one line of plain text: the mention tokens read as @name and the line breaks as spaces.
export const plainChatText = (
  body: string,
  nicknameOf: (userId: number) => string | undefined,
  unknownName: string,
): string =>
  body
    .replace(
      CHAT_MENTION_PATTERN,
      (_token, id: string) => `@${nicknameOf(Number(id)) ?? unknownName}`,
    )
    .replace(/\s+/g, ' ')
    .trim()

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Splits the text at the matches of the term, whatever their case, so a template can mark them without v-html.
export const splitByTerm = (text: string, term: string): TextPart[] => {
  const trimmed = term.trim()
  if (trimmed === '') {
    return [{ text, isMatch: false }]
  }
  // the capture group makes split keep the matches, at the odd indexes
  return text
    .split(new RegExp(`(${escapeRegExp(trimmed)})`, 'i'))
    .map((part, index) => ({ text: part, isMatch: index % 2 === 1 }))
    .filter((part) => part.text !== '')
}

// A long hit shows the stretch around its first match, so the marked term is never cut off by the line's end.
export const excerptAround = (text: string, term: string): string => {
  const index = text.search(new RegExp(escapeRegExp(term.trim()), 'i'))
  if (index === -1) {
    return text
  }
  const start = Math.max(0, index - EXCERPT_BEFORE)
  const end = Math.min(text.length, index + term.trim().length + EXCERPT_AFTER)
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}
