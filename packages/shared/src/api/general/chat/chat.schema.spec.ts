import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import {
  CHAT_GROUP_MEMBER_LIMIT,
  createChatGroupBody,
  editChatGroupBody,
  extractMentionIds,
  sendChatMessageBody,
} from './chat.schema'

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

describe('the member ids of a chat group', () => {
  const ids = (count: number) =>
    Array.from({ length: count }, (_, index) => index + 1)

  it('takes at most the member limit when creating a chat group', () => {
    expect(
      Value.Check(createChatGroupBody, {
        name: 'crew',
        memberIds: ids(CHAT_GROUP_MEMBER_LIMIT),
      }),
    ).toBe(true)
    expect(
      Value.Check(createChatGroupBody, {
        name: 'crew',
        memberIds: ids(CHAT_GROUP_MEMBER_LIMIT + 1),
      }),
    ).toBe(false)
  })

  it('takes at most the member limit when editing a chat group', () => {
    expect(
      Value.Check(editChatGroupBody, {
        memberIds: ids(CHAT_GROUP_MEMBER_LIMIT),
      }),
    ).toBe(true)
    expect(
      Value.Check(editChatGroupBody, {
        memberIds: ids(CHAT_GROUP_MEMBER_LIMIT + 1),
      }),
    ).toBe(false)
  })
})
