import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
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
import type { ErrorBody } from '~/tests/utils/errorBody'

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

describe('PUT /general/chat/:id/messages/:messageId/reactions/:emoji', () => {
  it('should need the chatWrite permission and skip the audit', async () => {
    expect(await configsOf(addReactionRoute)).toEqual([
      {
        method: 'PUT',
        config: { name: 'chatWrite', isPermissionNeeded: true, audit: false },
      },
    ])
  })

  it('refuses an emoji of more than 32 bytes', async () => {
    const { addMock } = setup()

    // Nine characters pass the schema, but each takes four bytes
    const response = await react(addReactionRoute, 'PUT', '😀'.repeat(9))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(addMock).not.toHaveBeenCalled()
  })

  it('answers a conflict at the 21st emoji', async () => {
    const { addMock } = setup()
    addMock.mockResolvedValue('limit')

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatReactionLimit)
  })

  it('answers notFound when the reactor or the message was removed meanwhile', async () => {
    const { addMock } = setup()
    addMock.mockResolvedValue('notFound')

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(404)
  })

  it('lets a non-moderator react in a read-only room', async () => {
    const { addMock } = setup()
    mockReadable({
      ...conversationRow(ChatConversationKind.ROOM, 7),
      isReadOnly: true,
    })

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(200)
    expect(addMock).toHaveBeenCalledWith(9, ATTENDEE.userId, '👍')
  })

  it('sends reactions.changed with the whole set', async () => {
    const { addMock } = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await react(addReactionRoute, 'PUT', '👍', prepare)

    expect(response.statusCode).toBe(200)
    expect(addMock).toHaveBeenCalledWith(9, ATTENDEE.userId, '👍')
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'reactions.changed',
      conversationId: 7,
      messageId: 9,
      reactions: REACTIONS,
    })
  })

  it('refuses a deleted message', async () => {
    const { addMock } = setup(
      messageRow({ conversationId: 7, body: '', deletedAt: new Date() }),
    )

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(404)
    expect(addMock).not.toHaveBeenCalled()
  })

  it('refuses a message of another conversation', async () => {
    const { addMock } = setup(messageRow({ conversationId: 99 }))

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(404)
    expect(addMock).not.toHaveBeenCalled()
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { addMock } = setup()
    mockChatActive(false)

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(404)
    expect(addMock).not.toHaveBeenCalled()
  })

  it('refuses a reaction in a direct message with a block', async () => {
    const { addMock } = setup()
    mockReadable(conversationRow(ChatConversationKind.DIRECT, 7))
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'isBlockedEitherWay',
    ).mockResolvedValue(true)

    const response = await react(addReactionRoute, 'PUT')

    expect(response.statusCode).toBe(404)
    expect(addMock).not.toHaveBeenCalled()
  })
})
