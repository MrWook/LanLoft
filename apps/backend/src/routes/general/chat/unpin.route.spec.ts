import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import PermissionsRepository from '../../../db/repository/Permissions'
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
import unpinRoute from './unpin.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const OTHER_MEMBER = { ...ATTENDEE, userId: 6 }

const setup = (
  kind: ChatConversationKind = ChatConversationKind.GROUP,
  wasPinned = true,
) => {
  mockChatActive()
  vi.spyOn(
    ChatBlocksRepository.prototype,
    'isBlockedEitherWay',
  ).mockResolvedValue(false)
  mockReadable({ ...conversationRow(kind, 7), ownerId: 5 })
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    messageRow({ conversationId: 7 }),
  )
  return vi
    .spyOn(ChatPinsRepository.prototype, 'unpin')
    .mockResolvedValue(wasPinned)
}

const unpin = async (user = ATTENDEE, prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    unpinRoute,
    { method: 'DELETE', url: '/chat/messages/9/pin' },
    user,
    '/chat',
    prepare,
  )

describe('DELETE /general/chat/messages/:id/pin', () => {
  it('should need chatWrite, list chatModerate and skip the audit', async () => {
    expect(await configsOf(unpinRoute)).toEqual([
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

  it('unpins and publishes message.unpinned', async () => {
    const unpinMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await unpin(ATTENDEE, prepare)

    expect(response.statusCode).toBe(204)
    expect(unpinMock).toHaveBeenCalledWith(9)
    expect(sendMock).toHaveBeenCalledWith([5, 6], {
      kind: 'message.unpinned',
      conversationId: 7,
      messageId: 9,
    })
  })

  it('publishes nothing for a message without a pin', async () => {
    setup(ChatConversationKind.GROUP, false)
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await unpin(ATTENDEE, prepare)

    expect(response.statusCode).toBe(204)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('lets a moderator unpin in a chat room', async () => {
    const unpinMock = setup(ChatConversationKind.ROOM)
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 1,
      routeName: 'chatModerate',
      permissionGroupId: 2,
    })

    const response = await unpin(OTHER_MEMBER)

    expect(response.statusCode).toBe(204)
    expect(unpinMock).toHaveBeenCalledWith(9)
  })

  it('refuses another member of a chat group with 403', async () => {
    const unpinMock = setup()

    const response = await unpin(OTHER_MEMBER)

    expect(response.statusCode).toBe(403)
    expect(unpinMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a chat group the viewer is not in', async () => {
    const unpinMock = setup()
    mockReadable(null)

    const response = await unpin()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
    expect(unpinMock).not.toHaveBeenCalled()
  })

  it('answers 404 while the chat is inactive', async () => {
    const writeMock = setup()
    mockChatActive(false)

    const response = await unpin()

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

    const response = await unpin()

    expect(response.statusCode).toBe(404)
    expect(writeMock).not.toHaveBeenCalled()
  })
})
