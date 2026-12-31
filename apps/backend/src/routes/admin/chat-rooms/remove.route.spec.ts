import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
} from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
} from '../../../../tests/chat/chatRoutes'
import removeRoute from './remove.route'

const setup = (rooms = [conversationRow(ChatConversationKind.ROOM, 8)]) => {
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findRooms',
  ).mockResolvedValue(rooms)
  return vi
    .spyOn(ChatConversationsRepository.prototype, 'removeRoom')
    .mockResolvedValue({ isRemoved: true, isAnnouncementsRoomCleared: false })
}

const remove = async (prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    removeRoute,
    { method: 'DELETE', url: '/admin/chat-rooms/8' },
    ATTENDEE,
    '/admin/chat-rooms',
    prepare,
  )

describe('DELETE /admin/chat-rooms/:id', () => {
  it('should need the chatRoomsManage permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(removeRoute)

    expect(method).toBe('DELETE')
    expect(config).toMatchObject({
      name: 'chatRoomsManage',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('removes a room with its messages, tells the holders and audits it', async () => {
    const removeMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')
    const { audits, prepare: prepareAudits } = captureAudits()

    const response = await remove((app) => {
      prepare(app)
      prepareAudits(app)
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(8)
    expect(holdersMock).toHaveBeenCalledWith('chatList', {
      kind: 'conversation.changed',
      conversationId: 8,
    })
    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('publishes the settings topic when the room was the announcement room', async () => {
    setup().mockResolvedValue({
      isRemoved: true,
      isAnnouncementsRoomCleared: true,
    })
    const { liveUpdates, prepare } = chatLiveUpdates()
    const publishMock = vi.spyOn(liveUpdates, 'publish')

    await remove(prepare)

    expect(publishMock).toHaveBeenCalledWith([LiveUpdateTopic.SETTINGS])
  })

  it('publishes no settings topic when the setting stays', async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const publishMock = vi.spyOn(liveUpdates, 'publish')

    await remove(prepare)

    expect(publishMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a missing room and for a room a feature owns', async () => {
    const removeMock = setup([
      {
        ...conversationRow(ChatConversationKind.ROOM, 8),
        ownerFeature: 'tournament',
      },
    ])

    expect((await remove()).statusCode).toBe(404)

    setup([])
    expect((await remove()).statusCode).toBe(404)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
