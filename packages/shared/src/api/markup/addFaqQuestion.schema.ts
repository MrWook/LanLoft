import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'
import { languageTypebox } from '../language.schema'

export const FAQ_QUESTION_MAX_LENGTH = 200
export const FAQ_ANSWER_MAX_LENGTH = 5000

// A heading may sit in a quote or a list item as well, so the marks of those are skipped before the test.
const ATX_HEADING = /^[\s>]*(?:(?:[-+*]|\d{1,9}[.)])[\s>]+)*#{1,2}(\s|$)/
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)\s*$/
const QUOTE_MARKS = /^[\s>]*/
const CODE_FENCE = /^[\s>]*(?:(?:[-+*]|\d{1,9}[.)])[\s>]+)*(`{3,}|~{3,})(.*)$/

// A heading of level 1 or 2 in the answer would split the question into two
// FAQ entries, since the FAQ lists its questions by the level 2 headings. A line
// of only "=" or "-" makes the line above it a setext heading, but only when
// that line has text, otherwise it is a rule. A code fence that is never closed
// would swallow every later question, while a heading inside a closed fence is
// only code.
export function splitsFaq(answer: string): boolean {
  const lines = answer.split(/\r\n|\r|\n/)
  let fence: string | null = null
  for (const [index, line] of lines.entries()) {
    const fenceMatch = CODE_FENCE.exec(line)
    if (fence) {
      // A closing fence is of the same character, at least as long and has no text behind it.
      const isClosing =
        fenceMatch !== null &&
        fenceMatch[1].startsWith(fence[0]) &&
        fenceMatch[1].length >= fence.length &&
        fenceMatch[2].trim() === ''
      if (isClosing) {
        fence = null
      }
    } else if (fenceMatch) {
      fence = fenceMatch[1]
    } else if (ATX_HEADING.test(line)) {
      return true
    } else {
      const previous =
        index > 0 ? lines[index - 1].replace(QUOTE_MARKS, '') : ''
      const isUnderline = SETEXT_UNDERLINE.test(line.replace(QUOTE_MARKS, ''))
      if (isUnderline && previous.trim() !== '') {
        return true
      }
    }
  }
  return fence !== null
}

// The question is one line that does not start with a heading mark, so it stays one level 2 heading.
export const addFaqQuestionBodySchema = Type.Object(
  {
    language: languageTypebox,
    question: Type.String({
      minLength: 1,
      maxLength: FAQ_QUESTION_MAX_LENGTH,
      pattern: '^(?!\\s*#)(?=.*\\S)[^\\r\\n]+$',
    }),
    answer: Type.String({ minLength: 1, maxLength: FAQ_ANSWER_MAX_LENGTH }),
  },
  { additionalProperties: false },
)

export const addFaqQuestionPayloadSchema = emptyResponseTypebox

export type AddFaqQuestionBodySchema = Static<typeof addFaqQuestionBodySchema>
