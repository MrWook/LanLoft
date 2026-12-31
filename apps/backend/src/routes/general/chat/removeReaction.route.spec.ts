import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
  messageRow,
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import addReactionRoute from './addReaction.route'
import removeReactionRoute from './removeReaction.route'

const REACTIONS = [{ emoji: '👍', userIds: [5, 6] }]

const setup = (stored = messageRow({ conversationId: 7 })) => {
  mockChatActive()
  mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    stored,
  )
  vi.spyOn(ChatMessagesRepository.prototype, 'findReactions').mockResolvedValue(
    REACTIONS,
  )
  return {
    addMock: vi
      .spyOn(ChatMessagesRepository.prototype, 'addReaction')
      .mockResolvedValue('added'),
    removeMock: vi
      .spyOn(ChatMessagesRepository.prototype, 'removeReaction')
      .mockResolvedValue(),
  }
}

const react = async (
  route: typeof addReactionRoute,
  method: 'PUT' | 'DELETE',
  emoji = '👍',
  prepare = chatLiveUpdates().prepare,
) =>
  await injectAs(
    route,
    {
      method,
      url: `/chat/7/messages/9/reactions/${encodeURIComponent(emoji)}`,
    },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('DELETE /general/chat/:id/messages/:messageId/reactions/:emoji', () => {
  it('should need the chatWrite permission and skip the audit', async () => {
    expect(await configsOf(removeReactionRoute)).toEqual([
      {
        method: 'DELETE',
        config: { name: 'chatWrite', isPermissionNeeded: true, audit: false },
      },
    ])
  })

  it('takes the reaction back and sends reactions.changed with the whole set', async () => {
    const { removeMock } = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await react(removeReactionRoute, 'DELETE', '👍', prepare)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(9, ATTENDEE.userId, '👍')
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'reactions.changed',
      conversationId: 7,
      messageId: 9,
      reactions: REACTIONS,
    })
  })

  it('refuses a deleted message', async () => {
    const { removeMock } = setup(
      messageRow({ conversationId: 7, body: '', deletedAt: new Date() }),
    )

    const response = await react(removeReactionRoute, 'DELETE')

    expect(response.statusCode).toBe(404)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { removeMock } = setup()
    mockChatActive(false)

    const response = await react(removeReactionRoute, 'DELETE')

    expect(response.statusCode).toBe(404)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('refuses an emoji of more than 32 bytes', async () => {
    const { removeMock } = setup()

    const response = await react(removeReactionRoute, 'DELETE', '😀'.repeat(9))

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('refuses a reaction in a direct message with a block', async () => {
    const { removeMock } = setup()
    mockReadable(conversationRow(ChatConversationKind.DIRECT, 7))
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'isBlockedEitherWay',
    ).mockResolvedValue(true)

    const response = await react(removeReactionRoute, 'DELETE')

    expect(response.statusCode).toBe(404)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
