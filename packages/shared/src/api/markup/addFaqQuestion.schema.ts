import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'
import { languageTypebox } from '../language.schema'

export const FAQ_QUESTION_MAX_LENGTH = 200
export const FAQ_ANSWER_MAX_LENGTH = 5000

const ATX_HEADING = /^ {0,3}#{1,2}(\s|$)/
const SETEXT_UNDERLINE = /^ {0,3}(={2,}|-{2,}) *$/

// A heading of level 1 or 2 in the answer would split the question into two
// FAQ entries, since the FAQ lists its questions by the level 2 headings. A line
// of only "=" or "-" makes the line above it a setext heading, but only when
// that line has text, otherwise it is a rule.
export function splitsFaq(answer: string): boolean {
  const lines = answer.split(/\r\n|\r|\n/)
  return lines.some((line, index) => {
    if (ATX_HEADING.test(line)) {
      return true
    }
    return (
      SETEXT_UNDERLINE.test(line) && index > 0 && lines[index - 1].trim() !== ''
    )
  })
}

// one line that does not start with a heading mark, so it stays one level 2 heading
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
