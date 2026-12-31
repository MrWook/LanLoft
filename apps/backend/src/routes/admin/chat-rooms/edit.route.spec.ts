import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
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
import editRoute from './edit.route'

const setup = (rooms = [conversationRow(ChatConversationKind.ROOM, 8)]) => {
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findRooms',
  ).mockResolvedValue(rooms)
  return vi
    .spyOn(ChatConversationsRepository.prototype, 'editRoom')
    .mockResolvedValue()
}

const edit = async (
  body: Record<string, unknown> = { name: 'new' },
  prepare = chatLiveUpdates().prepare,
) =>
  await injectAs(
    editRoute,
    { method: 'PUT', url: '/admin/chat-rooms/8', body },
    ATTENDEE,
    '/admin/chat-rooms',
    prepare,
  )

describe('PUT /admin/chat-rooms/:id', () => {
  it('should need the chatRoomsManage permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(editRoute)

    expect(method).toBe('PUT')
    expect(config).toMatchObject({
      name: 'chatRoomsManage',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('renames a room, tells the holders and audits it', async () => {
    const renameMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')
    const { audits, prepare: prepareAudits } = captureAudits()

    const response = await edit({ name: ' new ' }, (app) => {
      prepare(app)
      prepareAudits(app)
    })

    expect(response.statusCode).toBe(200)
    expect(renameMock).toHaveBeenCalledWith(8, {
      name: 'new',
      isReadOnly: false,
    })
    expect(holdersMock).toHaveBeenCalledWith('chatList', {
      kind: 'conversation.changed',
      conversationId: 8,
    })
    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('stores isReadOnly', async () => {
    const editMock = setup()

    const response = await edit({ name: 'new', isReadOnly: true })

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(8, { name: 'new', isReadOnly: true })
  })

  it('keeps the flag of the room when the body has none', async () => {
    const editMock = setup([
      { ...conversationRow(ChatConversationKind.ROOM, 8), isReadOnly: true },
    ])

    await edit({ name: 'new' })

    expect(editMock).toHaveBeenCalledWith(8, { name: 'new', isReadOnly: true })
  })

  it('refuses a name over 64 characters', async () => {
    const renameMock = setup()

    const response = await edit({ name: 'a'.repeat(65) })

    expect(response.statusCode).toBe(400)
    expect(renameMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a missing room and for a room a feature owns', async () => {
    const renameMock = setup([
      {
        ...conversationRow(ChatConversationKind.ROOM, 8),
        ownerFeature: 'tournament',
      },
    ])

    const owned = await edit()
    expect(owned.statusCode).toBe(404)

    setup([])
    const missing = await edit()
    expect(missing.statusCode).toBe(404)
    expect(renameMock).not.toHaveBeenCalled()
  })
})
