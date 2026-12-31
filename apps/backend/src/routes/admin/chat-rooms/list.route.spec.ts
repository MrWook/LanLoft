import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { configsOf, conversationRow } from '../../../../tests/chat/chatRoutes'
import listRoute from './list.route'

describe('GET /admin/chat-rooms', () => {
  it('should need the chatRoomsManage permission', async () => {
    const [{ method, config }] = await configsOf(listRoute)

    expect(method).toBe('GET')
    expect(config).toMatchObject({
      name: 'chatRoomsManage',
      isPermissionNeeded: true,
    })
  })

  it('returns isReadOnly', async () => {
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findRooms',
    ).mockResolvedValue([
      { ...conversationRow(ChatConversationKind.ROOM, 3), isReadOnly: true },
    ])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/admin/chat-rooms' },
      ATTENDEE,
      '/admin/chat-rooms',
    )

    expect(
      response.json<{ rooms: { isReadOnly: boolean }[] }>().rooms.at(0)
        ?.isReadOnly,
    ).toBe(true)
  })

  it('lists the rooms in their order', async () => {
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findRooms',
    ).mockResolvedValue([conversationRow(ChatConversationKind.ROOM, 3)])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/admin/chat-rooms' },
      ATTENDEE,
      '/admin/chat-rooms',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual({
      rooms: [
        {
          id: 3,
          name: 'conversation 3',
          position: 1,
          ownerFeature: null,
          ownerFeatureId: null,
          lastMessageId: null,
          isReadOnly: false,
          createdAt: '2026-12-22T10:00:00.000Z',
        },
      ],
    })
  })
})
