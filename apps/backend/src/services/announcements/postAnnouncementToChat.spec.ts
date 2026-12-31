import { describe, expect, it, vi } from 'vitest'
import {
  CHAT_BODY_MAX_LENGTH,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { FastifyInstance } from 'fastify'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../db/repository/chat/ChatMessages'
import SettingsRepository from '../../db/repository/Settings'
import setupFastify from '../../../tests/setup/setupFastify'
import {
  chatLiveUpdates,
  chatMessage,
  conversationRow,
  mockChatActive,
} from '../../../tests/chat/chatRoutes'
import * as pingModule from '../chat/pingChatMessage'
import postAnnouncementToChat from './postAnnouncementToChat'

const setup = async ({
  setting = '3',
  isReadOnly = true,
  isChatActive = true,
}: { setting?: string; isReadOnly?: boolean; isChatActive?: boolean } = {}) => {
  const app: FastifyInstance = await setupFastify()
  const { liveUpdates, prepare } = chatLiveUpdates()
  prepare(app)
  const sendMock = vi.spyOn(liveUpdates, 'sendToHolders')
  mockChatActive(isChatActive)
  vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(setting)
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findRooms',
  ).mockResolvedValue([
    { ...conversationRow(ChatConversationKind.ROOM, 3), isReadOnly },
  ])
  const createMock = vi
    .spyOn(ChatMessagesRepository.prototype, 'create')
    .mockResolvedValue({ status: 'created', id: 9 })
  vi.spyOn(ChatMessagesRepository.prototype, 'toChatMessage').mockResolvedValue(
    chatMessage({ id: 9, conversationId: 3 }),
  )
  const pingMock = vi.spyOn(pingModule, 'default').mockResolvedValue()
  return { app, sendMock, createMock, pingMock }
}

describe('postAnnouncementToChat', () => {
  it('posts as the author and publishes message.created', async () => {
    const { app, sendMock, createMock, pingMock } = await setup()

    await postAnnouncementToChat(app, { authorId: 5, message: 'Doors close' })

    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      conversationId: 3,
      authorId: 5,
      body: 'Doors close',
      replyToMessageId: null,
      mentionedUserIds: [],
    })
    expect(sendMock).toHaveBeenCalledExactlyOnceWith(
      'chatList',
      expect.objectContaining({
        kind: 'message.created',
        conversationId: 3,
      }),
    )
    expect(pingMock).toHaveBeenCalledTimes(1)
  })

  it('cuts a message that is longer than a chat message with an ellipsis', async () => {
    const { app, createMock } = await setup()

    await postAnnouncementToChat(app, {
      authorId: 5,
      message: 'a'.repeat(CHAT_BODY_MAX_LENGTH + 10),
    })

    const [{ body }] = createMock.mock.calls[0]
    expect(body).toHaveLength(CHAT_BODY_MAX_LENGTH)
    expect(body.endsWith('…')).toBe(true)
  })

  it('does nothing while no room is set', async () => {
    const { app, createMock } = await setup({ setting: '' })

    await postAnnouncementToChat(app, { authorId: 5, message: 'Hi' })

    expect(createMock).not.toHaveBeenCalled()
  })

  it('skips the post while the chat is inactive', async () => {
    const { app, createMock } = await setup({ isChatActive: false })

    await postAnnouncementToChat(app, { authorId: 5, message: 'Hi' })

    expect(createMock).not.toHaveBeenCalled()
  })

  it('skips a room that became writable', async () => {
    const { app, createMock } = await setup({ isReadOnly: false })

    await postAnnouncementToChat(app, { authorId: 5, message: 'Hi' })

    expect(createMock).not.toHaveBeenCalled()
  })

  it('skips a room that is gone', async () => {
    const { app, createMock } = await setup({ setting: '99' })

    await postAnnouncementToChat(app, { authorId: 5, message: 'Hi' })

    expect(createMock).not.toHaveBeenCalled()
  })

  it('publishes nothing when the room was removed before the post', async () => {
    const { app, sendMock, createMock, pingMock } = await setup()
    createMock.mockResolvedValue({ status: 'notFound' })

    await postAnnouncementToChat(app, { authorId: 5, message: 'Hi' })

    expect(sendMock).not.toHaveBeenCalled()
    expect(pingMock).not.toHaveBeenCalled()
  })

  it('skips the post when the author is gone and logs a warning', async () => {
    const { app, createMock } = await setup()
    const warnMock = vi.spyOn(app.log, 'warn')

    await postAnnouncementToChat(app, { authorId: null, message: 'Hi' })

    expect(createMock).not.toHaveBeenCalled()
    expect(warnMock).toHaveBeenCalledTimes(1)
  })

  it('logs a failure instead of rejecting', async () => {
    const { app, createMock } = await setup()
    createMock.mockRejectedValue(new Error('boom'))
    const errorMock = vi.spyOn(app.log, 'error')

    await expect(
      postAnnouncementToChat(app, { authorId: 5, message: 'Hi' }),
    ).resolves.toBeUndefined()

    expect(errorMock).toHaveBeenCalledTimes(1)
  })
})
