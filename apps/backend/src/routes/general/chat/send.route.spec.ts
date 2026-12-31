import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { FastifyInstance } from 'fastify'
import AttendeesRepository from '../../../db/repository/Attendees'
import PermissionsRepository from '../../../db/repository/Permissions'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { NotificationKey } from '../../../services/notifications/messages'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  attendeeEntry,
  chatLiveUpdates,
  chatMessage,
  configsOf,
  conversationRow,
  messageRow,
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import sendRoute from './send.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

interface SendBody {
  body: string
  replyToMessageId?: number
  pingReplied?: boolean
}

// A chat group 7 with the viewer (5) and the users 6 and 7, unless the spec says otherwise
const setup = (
  kind: ChatConversationKind = ChatConversationKind.GROUP,
  memberIds = [5, 6, 7],
) => {
  const conversation = conversationRow(
    kind,
    kind === ChatConversationKind.ROOM ? 3 : 7,
  )
  mockChatActive()
  mockReadable(conversation)
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue(memberIds)
  vi.spyOn(AttendeesRepository.prototype, 'findAll').mockResolvedValue(
    [5, 6, 7, 8].map((id) => attendeeEntry(id)),
  )
  vi.spyOn(ChatBlocksRepository.prototype, 'findBlockersOf').mockResolvedValue(
    [],
  )
  vi.spyOn(
    ChatBlocksRepository.prototype,
    'isBlockedEitherWay',
  ).mockResolvedValue(false)
  vi.spyOn(PermissionsRepository.prototype, 'findHolderIds').mockImplementation(
    async (ids) => await Promise.resolve([...ids]),
  )
  const createMock = vi
    .spyOn(ChatMessagesRepository.prototype, 'create')
    .mockResolvedValue({ status: 'created', id: 9 })
  const stored = chatMessage({ conversationId: conversation.id })
  vi.spyOn(ChatMessagesRepository.prototype, 'toChatMessage').mockResolvedValue(
    stored,
  )
  return { conversation, createMock, stored }
}

const send = async (
  body: SendBody,
  conversationId = 7,
  prepare: (app: FastifyInstance) => void = chatLiveUpdates().prepare,
) =>
  await injectAs(
    sendRoute,
    { method: 'POST', url: `/chat/${conversationId}/messages`, body },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('POST /general/chat/:id/messages', () => {
  it('should need the chatWrite permission, skip the audit and limit the rate', async () => {
    expect(await configsOf(sendRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'chatWrite',
          isPermissionNeeded: true,
          audit: false,
          checkedPermissions: ['chatModerate'],
          rateLimit: expect.objectContaining({
            max: 20,
            timeWindow: 10_000,
          }) as unknown,
        },
      },
    ])
  })

  it('stores the trimmed message and answers it', async () => {
    const { createMock, stored } = setup()

    const response = await send({ body: '  hello  ' })

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual(stored)
    expect(createMock).toHaveBeenCalledWith({
      conversationId: 7,
      authorId: ATTENDEE.userId,
      body: 'hello',
      replyToMessageId: null,
      mentionedUserIds: [],
    })
  })

  it('answers notFound and tells nobody when the viewer was removed after the check', async () => {
    const { createMock } = setup()
    createMock.mockResolvedValue({ status: 'notFound' })
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await send({ body: 'hello' }, 7, prepare)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(usersMock).not.toHaveBeenCalled()
  })

  describe('in a read-only room', () => {
    const readOnly = () => {
      const result = setup(ChatConversationKind.ROOM, [])
      mockReadable({ ...result.conversation, isReadOnly: true })
      return result
    }
    const allowModeration = (isAllowed: boolean) =>
      vi
        .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
        .mockResolvedValue(
          isAllowed
            ? { id: 1, routeName: 'chatModerate', permissionGroupId: 2 }
            : null,
        )

    it('refuses a non-moderator in a read-only room with 403 chatRoomReadOnly', async () => {
      const { createMock } = readOnly()
      allowModeration(false)

      const response = await send({ body: 'hello' }, 3)

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatRoomReadOnly)
      expect(createMock).not.toHaveBeenCalled()
    })

    it('refuses a reply of a non-moderator', async () => {
      const { createMock } = readOnly()
      allowModeration(false)
      vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
        messageRow({ id: 4, conversationId: 3 }),
      )

      const response = await send({ body: 'hello', replyToMessageId: 4 }, 3)

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatRoomReadOnly)
      expect(createMock).not.toHaveBeenCalled()
    })

    it('lets a moderator send in a read-only room', async () => {
      const { createMock } = readOnly()
      allowModeration(true)

      const response = await send({ body: 'hello' }, 3)

      expect(response.statusCode).toBe(200)
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: 3, body: 'hello' }),
      )
    })
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { createMock } = setup()
    mockChatActive(false)

    const response = await send({ body: 'hello' })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(createMock).not.toHaveBeenCalled()
  })

  it("answers notFound for a conversation the viewer can't read", async () => {
    const { createMock } = setup()
    mockReadable(null)

    const response = await send({ body: 'hello' })

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a body of only whitespace', async () => {
    const { createMock } = setup()

    const response = await send({ body: ' \n\t ' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a reply to a message of another conversation', async () => {
    const { createMock } = setup()
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      messageRow({ id: 4, conversationId: 99 }),
    )

    const response = await send({ body: 'hello', replyToMessageId: 4 })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a reply to a message that does not exist', async () => {
    const { createMock } = setup()
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      null,
    )

    const response = await send({ body: 'hello', replyToMessageId: 4 })

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('stores the mentions of the members, without the author', async () => {
    const { createMock } = setup()

    await send({ body: '<@6> and <@5> and <@7> and <@6>' })

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ mentionedUserIds: [6, 7] }),
    )
  })

  it('stores no mention for a user outside the conversation', async () => {
    const { createMock } = setup()

    const response = await send({
      body: '<@6> <@8> <@99999999999999999999> <@0>',
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ mentionedUserIds: [6] }),
    )
  })

  it('stores a mention of any attendee in a chat room', async () => {
    const { createMock } = setup(ChatConversationKind.ROOM, [])

    await send({ body: '<@8> <@1234>' }, 3)

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 3, mentionedUserIds: [8] }),
    )
  })

  it('stores no mention for an attendee without chatList in a chat room', async () => {
    const { createMock } = setup(ChatConversationKind.ROOM, [])
    const holdersMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHolderIds')
      .mockResolvedValue([5, 6, 7])

    await send({ body: '<@6> <@8>' }, 3)

    expect(holdersMock).toHaveBeenCalledWith([5, 6, 7, 8], 'chatList')
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ mentionedUserIds: [6] }),
    )
  })

  it('stores no mention for a user who blocked the author', async () => {
    const { createMock } = setup()
    const blockersMock = vi
      .spyOn(ChatBlocksRepository.prototype, 'findBlockersOf')
      .mockResolvedValue([6])

    await send({ body: '<@6> <@7>' })

    expect(blockersMock).toHaveBeenCalledWith(ATTENDEE.userId, [6, 7])
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ mentionedUserIds: [7] }),
    )
  })

  it('stores the replied author as a mention unless pingReplied is false', async () => {
    const { createMock } = setup()
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      messageRow({ id: 4, authorId: 6, conversationId: 7 }),
    )

    await send({ body: 'hello', replyToMessageId: 4 })
    await send({ body: 'hello', replyToMessageId: 4, pingReplied: false })

    expect(createMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ replyToMessageId: 4, mentionedUserIds: [6] }),
    )
    expect(createMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ replyToMessageId: 4, mentionedUserIds: [] }),
    )
  })

  it('refuses a direct message between users with a block', async () => {
    const { createMock } = setup(ChatConversationKind.DIRECT, [5, 6])
    const blockedMock = vi
      .spyOn(ChatBlocksRepository.prototype, 'isBlockedEitherWay')
      .mockResolvedValue(true)

    const response = await send({ body: 'hello' }, 7)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(blockedMock).toHaveBeenCalledWith(5, 6)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('sends message.created only to the members of a chat group', async () => {
    const { stored } = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')

    await send({ body: 'hello' }, 7, prepare)

    expect(usersMock).toHaveBeenCalledWith([5, 6, 7], {
      kind: 'message.created',
      conversationId: 7,
      message: stored,
    })
    expect(holdersMock).not.toHaveBeenCalled()
  })

  it('sends message.created of a chat room to the holders of chatList', async () => {
    const { stored } = setup(ChatConversationKind.ROOM, [])
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')

    await send({ body: 'hello' }, 3, prepare)

    expect(holdersMock).toHaveBeenCalledWith('chatList', {
      kind: 'message.created',
      conversationId: 3,
      message: stored,
    })
    expect(usersMock).not.toHaveBeenCalled()
  })

  it('pushes only to members without an open socket', async () => {
    const { conversation } = setup()
    vi.spyOn(
      ChatMessagesRepository.prototype,
      'toChatMessage',
    ).mockResolvedValue(
      chatMessage({
        conversationId: conversation.id,
        body: 'hello <@6>',
        mentionedUserIds: [6],
      }),
    )
    const { liveUpdates, prepare } = chatLiveUpdates()
    vi.spyOn(liveUpdates, 'hasOpenSocket').mockImplementation((id) => id === 7)
    const pushMocks: ReturnType<typeof vi.spyOn>[] = []
    const pushed: unknown[][] = []

    await send({ body: 'hello <@6>' }, 7, (app) => {
      prepare(app)
      pushMocks.push(
        vi
          .spyOn(app.notifier, 'pushChat')
          .mockImplementation(async (...args) => {
            pushed.push(args)
          }),
      )
    })

    await vi.waitFor(() => {
      expect(pushed).toHaveLength(1)
    })
    expect(pushed).toEqual([
      [
        [6],
        NotificationKey.CHAT_MENTION,
        {
          author: 'user1',
          conversation: 'conversation 7',
          text: 'hello @user',
          conversationId: 7,
        },
      ],
    ])
  })

  it('is rate limited to 20 in 10 seconds per user', async () => {
    setup()
    const app = await setupFastify()
    await registerRateLimit(app)
    app.addHook('onRequest', async (request) => {
      request.user = ATTENDEE
    })
    chatLiveUpdates().prepare(app)
    app.register(sendRoute, { prefix: '/chat' })
    const post = async () =>
      await app.inject({
        method: 'POST',
        url: '/chat/7/messages',
        body: { body: 'hello' },
      })

    for (let i = 0; i < 20; i++) {
      expect((await post()).statusCode).toBe(200)
    }
    const twentyFirst = await post()

    expect(twentyFirst.statusCode).toBe(429)
    expect(twentyFirst.json<ErrorBody>().code).toBe(ErrorCodes.tooManyRequests)
  })
})
