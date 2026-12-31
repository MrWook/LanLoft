import { describe, expect, it } from 'vitest'
import { splitsFaq } from './addFaqQuestion.schema'

describe('splitsFaq', () => {
  it.each(['# a', 'x\n## b', 'text\n====', 'text\n---', 'x\r\n## b'])(
    'should find a heading that splits the FAQ in %j',
    (answer) => {
      expect(splitsFaq(answer)).toBe(true)
    },
  )

  it.each(['### c', 'a\n\n---\nb', '#hashtag', 'plain text', '-'])(
    'should let %j through',
    (answer) => {
      expect(splitsFaq(answer)).toBe(false)
    },
  )
})
