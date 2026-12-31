import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import AttendeesRepository from '../../../db/repository/Attendees'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository, {
  ChatMemberGone,
} from '../../../db/repository/chat/ChatConversations'
import PermissionsRepository from '../../../db/repository/Permissions'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
} from '../../../../tests/tournament/routeHarness'
import {
  attendeeEntry,
  chatLiveUpdates,
  configsOf,
  conversationRow,
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import editGroupRoute from './editGroup.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const OTHER_MEMBER = { ...ATTENDEE, userId: 6 }

const setup = (
  ownerId: number | null = 5,
  kind = ChatConversationKind.GROUP,
) => {
  mockChatActive()
  mockReadable({ ...conversationRow(kind, 8), ownerId })
  vi.spyOn(AttendeesRepository.prototype, 'findAll').mockResolvedValue([
    attendeeEntry(5),
    attendeeEntry(6),
    attendeeEntry(7),
  ])
  vi.spyOn(PermissionsRepository.prototype, 'findHolderIds').mockResolvedValue([
    6, 7,
  ])
  vi.spyOn(ChatBlocksRepository.prototype, 'findBlockersOf').mockResolvedValue(
    [],
  )
  const memberMock = vi
    .spyOn(ChatConversationsRepository.prototype, 'findMemberIds')
    .mockResolvedValueOnce([5, 6])
    .mockResolvedValue([5, 7])
  const editMock = vi
    .spyOn(ChatConversationsRepository.prototype, 'editGroup')
    .mockResolvedValue()
  return { editMock, memberMock }
}

const edit = async (
  body: Record<string, unknown> = { name: 'new' },
  user = ATTENDEE,
  prepare = chatLiveUpdates().prepare,
) =>
  await injectAs(
    editGroupRoute,
    { method: 'PATCH', url: '/chat/groups/8', body },
    user,
    '/chat',
    prepare,
  )

describe('PATCH /general/chat/groups/:id', () => {
  it('should need the chatWrite permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(editGroupRoute)

    expect(method).toBe('PATCH')
    expect(config).toMatchObject({
      name: 'chatWrite',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('writes an audit row with the id of the group', async () => {
    setup()
    const { audits, prepare } = captureAudits()

    await edit({ name: 'new' }, ATTENDEE, prepare)

    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('lets only the owner edit a chat group', async () => {
    const { editMock } = setup()

    const refused = await edit({ name: 'new' }, OTHER_MEMBER)
    expect(refused.statusCode).toBe(403)
    expect(refused.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(editMock).not.toHaveBeenCalled()

    const response = await edit({ name: ' new ' })
    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(8, { name: 'new' })
  })

  it("refuses an edit of a feature's conversation", async () => {
    const { editMock } = setup(null, ChatConversationKind.ROOM)

    const response = await edit()

    expect(response.statusCode).toBe(403)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses to edit a feature group with 403 chatFeatureGroup', async () => {
    const { editMock } = setup()
    mockReadable({
      ...conversationRow(ChatConversationKind.GROUP, 8),
      ownerId: 5,
      ownerFeature: 'tournament',
    })

    const response = await edit({ name: 'new' })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatFeatureGroup)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses to add members to a feature group', async () => {
    const { editMock } = setup()
    mockReadable({
      ...conversationRow(ChatConversationKind.GROUP, 8),
      ownerId: 5,
      ownerFeature: 'gameSearch',
    })

    const response = await edit({ memberIds: [6, 7] })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.chatFeatureGroup)
    expect(editMock).not.toHaveBeenCalled()
  })

  it("answers notFound for a user who isn't a member", async () => {
    const { editMock } = setup()
    mockReadable(null)

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('sends conversation.changed to the members before and after, the removed ones included', async () => {
    const { editMock } = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await edit({ memberIds: [7] }, ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(8, { memberIds: [7] })
    expect(usersMock).toHaveBeenCalledWith([5, 6, 7], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })

  it('refuses a member who blocked the editor with notFound', async () => {
    const { editMock } = setup()
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'findBlockersOf',
    ).mockResolvedValue([7])

    const response = await edit({ memberIds: [7] })

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('keeps a member who blocked the owner while adding another', async () => {
    const { editMock } = setup()
    const blockersMock = vi
      .spyOn(ChatBlocksRepository.prototype, 'findBlockersOf')
      .mockImplementation(
        async (_writerId, among) =>
          await Promise.resolve(among.filter((id) => id === 6)),
      )

    const response = await edit({ memberIds: [6, 7] })

    expect(response.statusCode).toBe(200)
    expect(blockersMock).toHaveBeenCalledWith(5, [7])
    expect(editMock).toHaveBeenCalledWith(8, { memberIds: [6, 7] })
  })

  it("refuses a member who isn't an attendee or lacks chatList with notFound", async () => {
    const { editMock } = setup()

    const unknown = await edit({ memberIds: [99] })
    expect(unknown.statusCode).toBe(404)

    vi.spyOn(
      PermissionsRepository.prototype,
      'findHolderIds',
    ).mockResolvedValue([])
    // The first edit used up the members from before the change
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMemberIds',
    ).mockResolvedValue([5, 6])
    const withoutList = await edit({ memberIds: [7] })
    expect(withoutList.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses a name of only whitespace', async () => {
    const { editMock } = setup()

    const response = await edit({ name: '  ' })

    expect(response.statusCode).toBe(400)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a member removed after the check', async () => {
    const { editMock } = setup()
    editMock.mockRejectedValue(new ChatMemberGone())

    const response = await edit({ memberIds: [6, 7] })

    expect(response.statusCode).toBe(404)
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { editMock } = setup()
    mockChatActive(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })
})
