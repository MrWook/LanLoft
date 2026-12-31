import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { FastifyInstance } from 'fastify'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import setupFastify from '../../../tests/setup/setupFastify'
import {
  chatLiveUpdates,
  chatMessage,
  conversationRow,
  mockChatActive,
} from '../../../tests/chat/chatRoutes'
import { NotificationKey } from '../notifications/messages'
import pingChatMessage from './pingChatMessage'

const setup = async (openSocketIds: readonly number[] = []) => {
  const app: FastifyInstance = await setupFastify()
  const { liveUpdates, prepare } = chatLiveUpdates()
  prepare(app)
  vi.spyOn(liveUpdates, 'hasOpenSocket').mockImplementation((id) =>
    openSocketIds.includes(id),
  )
  mockChatActive()
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6, 7, 8])
  vi.spyOn(ChatBlocksRepository.prototype, 'findBlockersOf').mockResolvedValue(
    [],
  )
  const pushMock = vi.spyOn(app.notifier, 'pushChat').mockResolvedValue()
  return { app, pushMock }
}

describe('pingChatMessage', () => {
  it('pushes only the mentioned users of a chat room', async () => {
    const { app, pushMock } = await setup()
    const message = chatMessage({
      body: 'hi <@6>',
      mentionedUserIds: [6],
    })

    await pingChatMessage(
      app,
      conversationRow(ChatConversationKind.ROOM, 3),
      message,
    )

    expect(pushMock).toHaveBeenCalledTimes(1)
    expect(pushMock).toHaveBeenCalledWith([6], NotificationKey.CHAT_MENTION, {
      author: 'user1',
      conversation: 'conversation 3',
      text: 'hi @user',
      conversationId: 3,
    })
  })

  it('pushes the members of a chat group, the mentioned ones as a mention', async () => {
    const { app, pushMock } = await setup()
    const message = chatMessage({ conversationId: 7, mentionedUserIds: [6] })

    await pingChatMessage(
      app,
      conversationRow(ChatConversationKind.GROUP, 7),
      message,
    )

    expect(pushMock).toHaveBeenCalledTimes(2)
    expect(pushMock).toHaveBeenCalledWith(
      [6],
      NotificationKey.CHAT_MENTION,
      expect.objectContaining({ conversationId: 7 }) as unknown,
    )
    expect(pushMock).toHaveBeenCalledWith(
      [7, 8],
      NotificationKey.CHAT_MESSAGE,
      expect.objectContaining({ conversationId: 7 }) as unknown,
    )
  })

  it('names a direct message after its author, as it has no name of its own', async () => {
    const { app, pushMock } = await setup()

    await pingChatMessage(
      app,
      conversationRow(ChatConversationKind.DIRECT, 7),
      chatMessage({ conversationId: 7 }),
    )

    expect(pushMock).toHaveBeenCalledWith(
      [6, 7, 8],
      NotificationKey.CHAT_MESSAGE,
      expect.objectContaining({ conversation: 'user1' }) as unknown,
    )
  })

  it('leaves out users who blocked the author and users with an open socket', async () => {
    const { app, pushMock } = await setup([7])
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'findBlockersOf',
    ).mockResolvedValue([6])

    await pingChatMessage(
      app,
      conversationRow(ChatConversationKind.GROUP, 7),
      chatMessage({ conversationId: 7 }),
    )

    expect(pushMock).toHaveBeenCalledWith(
      [8],
      NotificationKey.CHAT_MESSAGE,
      expect.objectContaining({ conversationId: 7 }) as unknown,
    )
  })

  it('pushes nothing while the chat menu entry is inactive', async () => {
    const { app, pushMock } = await setup()
    mockChatActive(false)

    await pingChatMessage(
      app,
      conversationRow(ChatConversationKind.GROUP, 7),
      chatMessage({ conversationId: 7 }),
    )

    expect(pushMock).not.toHaveBeenCalled()
  })

  it('logs an error and swallows it, since nobody awaits the call', async () => {
    const { app, pushMock } = await setup()
    pushMock.mockRejectedValue(new Error('push is down'))
    const logMock = vi.spyOn(app.log, 'error').mockReturnValue()

    await expect(
      pingChatMessage(
        app,
        conversationRow(ChatConversationKind.GROUP, 7),
        chatMessage({ conversationId: 7 }),
      ),
    ).resolves.toBeUndefined()

    expect(logMock).toHaveBeenCalledWith(
      expect.any(Error),
      'pushing a chat message failed',
    )
  })
})
