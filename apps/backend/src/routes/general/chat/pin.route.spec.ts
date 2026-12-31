import { describe, expect, it, vi } from 'vitest'
import {
  ChatConversationKind,
  type ChatPin,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import PermissionsRepository from '../../../db/repository/Permissions'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
} from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
  messageRow,
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import pinRoute from './pin.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const OTHER_MEMBER = { ...ATTENDEE, userId: 6 }

const PIN: ChatPin = {
  messageId: 9,
  body: 'hello',
  authorId: 2,
  authorName: 'user1',
  pinnedAt: '2026-12-25T10:00:00.000Z',
  pinnedByName: 'user1',
}

const setup = (
  kind: ChatConversationKind = ChatConversationKind.GROUP,
  overrides: Partial<ReturnType<typeof conversationRow>> = {},
  stored = messageRow({ conversationId: 7 }),
) => {
  mockChatActive()
  vi.spyOn(
    ChatBlocksRepository.prototype,
    'isBlockedEitherWay',
  ).mockResolvedValue(false)
  mockReadable({ ...conversationRow(kind, 7), ownerId: 5, ...overrides })
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    stored,
  )
  vi.spyOn(
    ChatPinsRepository.prototype,
    'findForConversation',
  ).mockResolvedValue([PIN])
  return vi
    .spyOn(ChatPinsRepository.prototype, 'pin')
    .mockResolvedValue('pinned')
}

const allowModeration = (isAllowed: boolean) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockResolvedValue(
      isAllowed
        ? { id: 1, routeName: 'chatModerate', permissionGroupId: 2 }
        : null,
    )

const pin = async (user = ATTENDEE, prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    pinRoute,
    { method: 'PUT', url: '/chat/messages/9/pin' },
    user,
    '/chat',
    prepare,
  )

describe('PUT /general/chat/messages/:id/pin', () => {
  it('should need chatWrite, list chatModerate and skip the audit', async () => {
    expect(await configsOf(pinRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'chatWrite',
          isPermissionNeeded: true,
          audit: false,
          checkedPermissions: ['chatModerate'],
        },
      },
    ])
  })

  it('lets a moderator pin in a chat room', async () => {
    const pinMock = setup(ChatConversationKind.ROOM)
    allowModeration(true)

    const response = await pin(OTHER_MEMBER)

    expect(response.statusCode).toBe(200)
    expect(response.json<ChatPin>()).toEqual(PIN)
    expect(pinMock).toHaveBeenCalledWith(7, 9, OTHER_MEMBER.userId)
  })

  it('refuses a non-moderator in a chat room with 403', async () => {
    const pinMock = setup(ChatConversationKind.ROOM)
    allowModeration(false)

    const response = await pin()

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it('lets the owner pin in a chat group', async () => {
    const pinMock = setup(ChatConversationKind.GROUP, { ownerId: 5 })

    const response = await pin()

    expect(response.statusCode).toBe(200)
    expect(pinMock).toHaveBeenCalledWith(7, 9, ATTENDEE.userId)
  })

  it('refuses another member of a chat group with 403', async () => {
    const pinMock = setup(ChatConversationKind.GROUP, { ownerId: 5 })

    const response = await pin(OTHER_MEMBER)

    expect(response.statusCode).toBe(403)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it('refuses to pin in a feature chat group with 403', async () => {
    const pinMock = setup(ChatConversationKind.GROUP, {
      ownerId: null,
      ownerFeature: 'tournamentTeam',
      ownerFeatureId: 4,
    })

    const response = await pin()

    expect(response.statusCode).toBe(403)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it('lets either person pin in a direct message', async () => {
    const pinMock = setup(ChatConversationKind.DIRECT, { ownerId: null })

    const first = await pin(ATTENDEE)
    const second = await pin(OTHER_MEMBER)

    expect(first.statusCode).toBe(200)
    expect(second.statusCode).toBe(200)
    expect(pinMock).toHaveBeenCalledTimes(2)
  })

  it('answers 404 for a message of a chat group the viewer is not in', async () => {
    const pinMock = setup()
    mockReadable(null)

    const response = await pin()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a missing message', async () => {
    const pinMock = setup()
    vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
      null,
    )

    const response = await pin()

    expect(response.statusCode).toBe(404)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it('refuses a deleted message with 404', async () => {
    const pinMock = setup(
      ChatConversationKind.GROUP,
      {},
      messageRow({ conversationId: 7, deletedAt: new Date() }),
    )

    const response = await pin()

    expect(response.statusCode).toBe(404)
    expect(pinMock).not.toHaveBeenCalled()
  })

  it.each(['deleted', 'notFound'] as const)(
    'answers 404 when the pin answers %s (the message deleted or the pinner removed meanwhile)',
    async (result) => {
      setup()
      vi.spyOn(ChatPinsRepository.prototype, 'pin').mockResolvedValue(result)
      const { liveUpdates, prepare } = chatLiveUpdates()
      const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

      const response = await pin(ATTENDEE, prepare)

      expect(response.statusCode).toBe(404)
      expect(sendMock).not.toHaveBeenCalled()
    },
  )

  it('refuses a sixth pin with 409 chatPinLimit', async () => {
    setup()
    vi.spyOn(ChatPinsRepository.prototype, 'pin').mockResolvedValue('limit')
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await pin(ATTENDEE, prepare)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatPinLimit)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('publishes message.pinned', async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await pin(ATTENDEE, prepare)

    expect(sendMock).toHaveBeenCalledWith([5, 6], {
      kind: 'message.pinned',
      conversationId: 7,
      pin: PIN,
    })
  })

  it('publishes nothing when the message was pinned already', async () => {
    setup()
    vi.spyOn(ChatPinsRepository.prototype, 'pin').mockResolvedValue('already')
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await pin(ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('is no audit record', async () => {
    setup()
    const { audits, prepare: auditPrepare } = captureAudits()
    const { prepare } = chatLiveUpdates()

    await pin(ATTENDEE, (app) => {
      prepare(app)
      auditPrepare(app)
    })

    expect(audits[0]).toBeUndefined()
  })

  it('answers 404 while the chat is inactive', async () => {
    const writeMock = setup()
    mockChatActive(false)

    const response = await pin()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(writeMock).not.toHaveBeenCalled()
  })

  it('answers 404 in a direct message with a block', async () => {
    const writeMock = setup(ChatConversationKind.DIRECT)
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'isBlockedEitherWay',
    ).mockResolvedValue(true)

    const response = await pin()

    expect(response.statusCode).toBe(404)
    expect(writeMock).not.toHaveBeenCalled()
  })
})
