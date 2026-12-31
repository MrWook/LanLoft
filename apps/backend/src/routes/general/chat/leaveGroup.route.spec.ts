import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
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
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import leaveGroupRoute from './leaveGroup.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setup = (kind = ChatConversationKind.GROUP) => {
  mockChatActive()
  mockReadable({ ...conversationRow(kind, 8), ownerId: 5 })
  vi.spyOn(ChatConversationsRepository.prototype, 'findMemberIds')
    .mockResolvedValueOnce([5, 6])
    .mockResolvedValue([6])
  return vi
    .spyOn(ChatConversationsRepository.prototype, 'leave')
    .mockResolvedValue({ outcome: 'left', ownerId: 6 })
}

const leave = async (prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    leaveGroupRoute,
    { method: 'POST', url: '/chat/groups/8/leave' },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('POST /general/chat/groups/:id/leave', () => {
  it('should need the chatWrite permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(leaveGroupRoute)

    expect(method).toBe('POST')
    expect(config).toMatchObject({
      name: 'chatWrite',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('writes an audit row with the id of the group', async () => {
    setup()
    const { audits, prepare } = captureAudits()

    await leave(prepare)

    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('hands the group over when the owner leaves and tells the leaver too', async () => {
    const leaveMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await leave(prepare)

    expect(response.statusCode).toBe(200)
    expect(leaveMock).toHaveBeenCalledWith(8, 5)
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })

  it('deletes the group with its last member', async () => {
    const leaveMock = setup()
    leaveMock.mockResolvedValue({ outcome: 'deleted' })
    vi.spyOn(ChatConversationsRepository.prototype, 'findMemberIds')
      .mockReset()
      .mockResolvedValue([5])
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await leave(prepare)

    expect(response.statusCode).toBe(200)
    expect(usersMock).toHaveBeenCalledWith([5], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })

  it('refuses to leave a room or a direct message', async () => {
    for (const kind of [
      ChatConversationKind.ROOM,
      ChatConversationKind.DIRECT,
    ]) {
      const leaveMock = setup(kind)

      const response = await leave()

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
      expect(leaveMock).not.toHaveBeenCalled()
    }
  })

  it('lets a member leave a feature group and records it', async () => {
    const leaveMock = setup()
    mockReadable({
      ...conversationRow(ChatConversationKind.GROUP, 8),
      ownerId: null,
      ownerFeature: 'tournament',
    })

    const response = await leave()

    expect(response.statusCode).toBe(200)
    expect(leaveMock).toHaveBeenCalledWith(8, 5)
  })

  it("answers notFound for a user who isn't a member", async () => {
    const leaveMock = setup()
    mockReadable(null)

    const response = await leave()

    expect(response.statusCode).toBe(404)
    expect(leaveMock).not.toHaveBeenCalled()
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const leaveMock = setup()
    mockChatActive(false)

    const response = await leave()

    expect(response.statusCode).toBe(404)
    expect(leaveMock).not.toHaveBeenCalled()
  })
})
