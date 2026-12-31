import { describe, expect, it, vi } from 'vitest'
import publishFeatureGroupChange, {
  publishFeatureGroupRename,
} from './publishFeatureGroupChange'
import { noFeatureGroupChange } from './syncFeatureGroup'
import setupFastify from '~/tests/setup/setupFastify'
import { chatLiveUpdates, mockChatActive } from '~/tests/chat/chatRoutes'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'

const fastifyWith = async () => {
  const { liveUpdates, prepare } = chatLiveUpdates()
  const fastify = await setupFastify()
  prepare(fastify)
  const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
  return { fastify, sendToUsers }
}

describe('publishFeatureGroupChange', () => {
  it('should publish conversation.changed to the added and the removed', async () => {
    const { fastify, sendToUsers } = await fastifyWith()

    publishFeatureGroupChange(fastify, {
      conversationId: 8,
      added: [1, 2],
      removed: [3],
    })

    expect(sendToUsers).toHaveBeenCalledWith([1, 2, 3], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })

  it('should publish nothing when no group changed', async () => {
    const { fastify, sendToUsers } = await fastifyWith()

    publishFeatureGroupChange(fastify, noFeatureGroupChange())

    expect(sendToUsers).not.toHaveBeenCalled()
  })
})

describe('publishFeatureGroupRename', () => {
  it('should publish nothing without a group', async () => {
    const { fastify, sendToUsers } = await fastifyWith()

    await publishFeatureGroupRename(fastify, null)

    expect(sendToUsers).not.toHaveBeenCalled()
  })

  it('should publish nothing while the chat is inactive', async () => {
    mockChatActive(false)
    const { fastify, sendToUsers } = await fastifyWith()

    await publishFeatureGroupRename(fastify, 8)

    expect(sendToUsers).not.toHaveBeenCalled()
  })

  it("should publish conversation.changed to the group's members while the chat is active", async () => {
    mockChatActive(true)
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMemberIds',
    ).mockResolvedValue([4, 5])
    const { fastify, sendToUsers } = await fastifyWith()

    await publishFeatureGroupRename(fastify, 8)

    expect(sendToUsers).toHaveBeenCalledWith([4, 5], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })
})
