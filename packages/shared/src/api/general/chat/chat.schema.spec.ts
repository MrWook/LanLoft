import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { extractMentionIds, sendChatMessageBody } from './chat.schema'

describe('extractMentionIds', () => {
  it('returns the distinct ids of the mention tokens in order', () => {
    expect(extractMentionIds('hi <@3> and <@12>, <@3>!')).toEqual([3, 12])
  })
  it('ignores tokens inside text that only look alike', () => {
    expect(extractMentionIds('<@> <@x1> @5')).toEqual([])
  })
})

describe('sendChatMessageBody', () => {
  it('refuses a body of 4001 characters and an empty one', () => {
    expect(Value.Check(sendChatMessageBody, { body: 'a'.repeat(4001) })).toBe(
      false,
    )
    expect(Value.Check(sendChatMessageBody, { body: '' })).toBe(false)
  })
})
