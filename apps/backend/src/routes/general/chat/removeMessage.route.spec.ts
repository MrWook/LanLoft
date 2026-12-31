import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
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
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import removeRoute from './removeMessage.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const OTHER_MEMBER = { ...ATTENDEE, userId: 6 }

const setup = (
  kind: ChatConversationKind = ChatConversationKind.GROUP,
  stored = messageRow({ conversationId: 7 }),
) => {
  mockReadable(conversationRow(kind, 7))
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    stored,
  )
  vi.spyOn(ChatPinsRepository.prototype, 'unpin').mockResolvedValue(false)
  return vi
    .spyOn(ChatMessagesRepository.prototype, 'softDelete')
    .mockResolvedValue()
}

const allowModeration = (isAllowed: boolean) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockResolvedValue(
      isAllowed
        ? { id: 1, routeName: 'chatModerate', permissionGroupId: 2 }
        : null,
    )

const remove = async (user = ATTENDEE, prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    removeRoute,
    { method: 'DELETE', url: '/chat/7/messages/9' },
    user,
    '/chat',
    prepare,
  )

describe('DELETE /general/chat/:id/messages/:messageId', () => {
  it('should need chatWrite, list chatModerate and skip the audit', async () => {
    expect(await configsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'chatWrite',
          isPermissionNeeded: true,
          audit: false,
          checkedPermissions: ['chatModerate'],
        },
      },
    ])
  })

  it('lets the author delete', async () => {
    const softDeleteMock = setup()
    const { audits, prepare: auditPrepare } = captureAudits()
    const { prepare } = chatLiveUpdates()

    const response = await remove(ATTENDEE, (app) => {
      prepare(app)
      auditPrepare(app)
    })

    expect(response.statusCode).toBe(200)
    expect(softDeleteMock).toHaveBeenCalledWith(9)
    expect(audits[0]).toBeUndefined()
  })

  it('lets a chatModerate holder delete in a room and audits it as staff', async () => {
    const softDeleteMock = setup(ChatConversationKind.ROOM)
    allowModeration(true)
    const { audits, prepare: auditPrepare } = captureAudits()
    const { prepare } = chatLiveUpdates()

    const response = await remove(OTHER_MEMBER, (app) => {
      prepare(app)
      auditPrepare(app)
    })

    expect(response.statusCode).toBe(200)
    expect(softDeleteMock).toHaveBeenCalledWith(9)
    expect(audits[0]).toMatchObject({ targetId: 9, scope: 'staff' })
  })

  it('refuses a moderator in a chat group with notFound', async () => {
    const softDeleteMock = setup()
    allowModeration(true)
    mockReadable(null)

    const response = await remove(OTHER_MEMBER)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(softDeleteMock).not.toHaveBeenCalled()
  })

  it("refuses a moderator who is a member of a chat group, for it isn't theirs to moderate", async () => {
    const softDeleteMock = setup()
    allowModeration(true)

    const response = await remove(OTHER_MEMBER)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(softDeleteMock).not.toHaveBeenCalled()
  })

  it("refuses another user's message in a room without chatModerate", async () => {
    const softDeleteMock = setup(ChatConversationKind.ROOM)
    allowModeration(false)

    const response = await remove(OTHER_MEMBER)

    expect(response.statusCode).toBe(403)
    expect(softDeleteMock).not.toHaveBeenCalled()
  })

  it('refuses a message of another conversation', async () => {
    const softDeleteMock = setup(
      ChatConversationKind.GROUP,
      messageRow({ conversationId: 99 }),
    )

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(softDeleteMock).not.toHaveBeenCalled()
  })

  it('leaves a deleted message as it is and answers 200', async () => {
    const softDeleteMock = setup(
      ChatConversationKind.GROUP,
      messageRow({ conversationId: 7, body: '', deletedAt: new Date() }),
    )

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(softDeleteMock).not.toHaveBeenCalled()
  })

  it('sends message.deleted', async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await remove(ATTENDEE, prepare)

    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'message.deleted',
      conversationId: 7,
      messageId: 9,
    })
  })

  it('unpins a deleted message and publishes message.unpinned', async () => {
    setup()
    const unpinMock = vi
      .spyOn(ChatPinsRepository.prototype, 'unpin')
      .mockResolvedValue(true)
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await remove(ATTENDEE, prepare)

    expect(unpinMock).toHaveBeenCalledWith(9)
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'message.unpinned',
      conversationId: 7,
      messageId: 9,
    })
  })

  it('publishes no message.unpinned for a message without a pin', async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await remove(ATTENDEE, prepare)

    expect(usersMock).toHaveBeenCalledTimes(1)
  })
})
