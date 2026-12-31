import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
} from '../../../../tests/chat/chatRoutes'
import reorderRoute from './reorder.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setup = () => {
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findRooms',
  ).mockResolvedValue([
    conversationRow(ChatConversationKind.ROOM, 3),
    conversationRow(ChatConversationKind.ROOM, 4),
    {
      ...conversationRow(ChatConversationKind.ROOM, 5),
      ownerFeature: 'tournament',
    },
  ])
  return vi
    .spyOn(ChatConversationsRepository.prototype, 'reorderRooms')
    .mockResolvedValue()
}

const reorder = async (ids: number[], prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    reorderRoute,
    { method: 'PUT', url: '/admin/chat-rooms/order', body: { ids } },
    ATTENDEE,
    '/admin/chat-rooms',
    prepare,
  )

describe('PUT /admin/chat-rooms/order', () => {
  it('should need the chatRoomsManage permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(reorderRoute)

    expect(method).toBe('PUT')
    expect(config).toMatchObject({
      name: 'chatRoomsManage',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('reorders the rooms and tells the holders', async () => {
    const reorderMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')

    const response = await reorder([4, 3], prepare)

    expect(response.statusCode).toBe(200)
    expect(reorderMock).toHaveBeenCalledWith([4, 3])
    expect(holdersMock).toHaveBeenCalledWith('chatList', {
      kind: 'conversation.changed',
      conversationId: 4,
    })
  })

  it('refuses ids that do not name every room an admin manages', async () => {
    const reorderMock = setup()

    const partial = await reorder([3])
    expect(partial.statusCode).toBe(400)
    expect(partial.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)

    const owned = await reorder([3, 4, 5])
    expect(owned.statusCode).toBe(400)

    const unknown = await reorder([3, 99])
    expect(unknown.statusCode).toBe(400)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})
