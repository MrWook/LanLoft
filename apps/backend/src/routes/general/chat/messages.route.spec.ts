import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  chatMessage,
  configsOf,
  conversationRow,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import type { ChatMessagesTable } from '../../../db/schema/chat/chatMessages'
import messagesRoute from './messages.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const PIN = {
  messageId: 4,
  body: 'pinned text',
  authorId: 2,
  authorName: 'user1',
  pinnedAt: '2026-12-25T10:00:00.000Z',
  pinnedByName: 'orga',
}

const messageRow = (id: number, conversationId: number): ChatMessagesTable => ({
  id,
  conversationId,
  authorId: 1,
  body: 'text',
  replyToMessageId: null,
  createdAt: new Date(),
  editedAt: null,
  deletedAt: null,
})

const get = (url: string) =>
  injectAs(messagesRoute, { method: 'GET', url }, ATTENDEE, '/chat')

describe('GET /general/chat/:id/messages', () => {
  it('should need the chatList permission', async () => {
    expect(await configsOf(messagesRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'chatList', isPermissionNeeded: true },
      },
    ])
  })

  it("answers notFound for a chat group the viewer isn't a member of", async () => {
    mockReadable(null)
    const findMock = vi.spyOn(ChatMessagesRepository.prototype, 'findPage')

    const response = await get('/chat/7/messages')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('pages with before and after', async () => {
    const readable = mockReadable(
      conversationRow(ChatConversationKind.GROUP, 7),
    )
    vi.spyOn(
      ChatPinsRepository.prototype,
      'findForConversation',
    ).mockResolvedValue([])
    const messages = [chatMessage({ id: 4 }), chatMessage({ id: 5 })]
    const findMock = vi
      .spyOn(ChatMessagesRepository.prototype, 'findPage')
      .mockResolvedValue(messages)

    const older = await get('/chat/7/messages?before=10&limit=2')
    const newer = await get('/chat/7/messages?after=3')

    expect(older.statusCode).toBe(200)
    expect(older.json<{ messages: unknown }>()).toEqual({
      messages,
      pins: [],
    })
    expect(readable).toHaveBeenCalledWith(7, ATTENDEE.userId)
    expect(findMock).toHaveBeenNthCalledWith(
      1,
      7,
      { before: 10, after: undefined, around: undefined, limit: 2 },
      ATTENDEE.userId,
    )
    expect(newer.statusCode).toBe(200)
    expect(findMock).toHaveBeenNthCalledWith(
      2,
      7,
      { before: undefined, after: 3, around: undefined, limit: 50 },
      ATTENDEE.userId,
    )
  })

  it('returns the pins of the conversation', async () => {
    mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
    vi.spyOn(ChatMessagesRepository.prototype, 'findPage').mockResolvedValue([
      chatMessage({ id: 4 }),
    ])
    const pinsMock = vi
      .spyOn(ChatPinsRepository.prototype, 'findForConversation')
      .mockResolvedValue([PIN])

    const response = await get('/chat/7/messages')

    expect(response.statusCode).toBe(200)
    expect(response.json<{ pins: unknown }>().pins).toEqual([PIN])
    expect(pinsMock).toHaveBeenCalledWith(7)
  })

  it('refuses before and after together', async () => {
    mockReadable(conversationRow())
    const findMock = vi.spyOn(ChatMessagesRepository.prototype, 'findPage')

    const response = await get('/chat/3/messages?before=10&after=3')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('loads the messages around a message of the conversation', async () => {
    mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
    vi.spyOn(
      ChatPinsRepository.prototype,
      'findForConversation',
    ).mockResolvedValue([])
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      messageRow(15, 7),
    )
    const findMock = vi
      .spyOn(ChatMessagesRepository.prototype, 'findPage')
      .mockResolvedValue([chatMessage({ id: 15 })])

    const response = await get('/chat/7/messages?around=15&limit=10')

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledWith(
      7,
      { before: undefined, after: undefined, around: 15, limit: 10 },
      ATTENDEE.userId,
    )
  })

  it.each(['before=3', 'after=3'])(
    'refuses around together with %s with 400',
    async (other) => {
      mockReadable(conversationRow())
      const findMock = vi.spyOn(ChatMessagesRepository.prototype, 'findPage')

      const response = await get(`/chat/3/messages?around=10&${other}`)

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
      expect(findMock).not.toHaveBeenCalled()
    },
  )

  it('answers 404 for around a message of another conversation', async () => {
    mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      messageRow(15, 8),
    )
    const findMock = vi.spyOn(ChatMessagesRepository.prototype, 'findPage')

    const response = await get('/chat/7/messages?around=15')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('answers 404 for around an unknown message', async () => {
    mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      null,
    )

    const response = await get('/chat/7/messages?around=15')

    expect(response.statusCode).toBe(404)
  })
})
