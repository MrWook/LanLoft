import { describe, expect, it, vi } from 'vitest'
import {
  type ChatConversation,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import AttendeesRepository from '../../../db/repository/Attendees'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository, {
  ChatMemberGone,
} from '../../../db/repository/chat/ChatConversations'
import PermissionsRepository from '../../../db/repository/Permissions'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
} from '../../../../tests/tournament/routeHarness'
import {
  attendeeEntry,
  chatLiveUpdates,
  configsOf,
  mockChatActive,
} from '../../../../tests/chat/chatRoutes'
import createGroupRoute from './createGroup.route'

const group = (
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: 8,
  kind: ChatConversationKind.GROUP,
  name: 'squad',
  partnerId: null,
  ownerId: 5,
  isFeatureOwned: false,
  isReadOnly: false,
  ownerFeature: null,
  memberIds: [5, 6],
  unreadCount: 0,
  mentionCount: 0,
  lastMessageId: null,
  lastReadMessageId: null,
  ...overrides,
})

const setup = () => {
  mockChatActive()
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
  const createMock = vi
    .spyOn(ChatConversationsRepository.prototype, 'createGroup')
    .mockResolvedValue(8)
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findForUser',
  ).mockResolvedValue([group()])
  return { createMock }
}

const create = async (
  body: Record<string, unknown> = { name: 'squad', memberIds: [6] },
  prepare = chatLiveUpdates().prepare,
) =>
  await injectAs(
    createGroupRoute,
    { method: 'POST', url: '/chat/groups', body },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('POST /general/chat/groups', () => {
  it('should need the chatWrite permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(createGroupRoute)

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

    await create({ name: 'squad', memberIds: [6] }, prepare)

    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('creates the group with the trimmed name and sends conversation.changed', async () => {
    const { createMock } = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await create({ name: ' squad ', memberIds: [6] }, prepare)

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual(group())
    expect(createMock).toHaveBeenCalledWith(5, 'squad', [6])
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
  })

  it('keeps the owner a member whatever memberIds says', async () => {
    const { createMock } = setup()

    await create({ name: 'squad', memberIds: [5, 6] })

    // The repository adds the owner itself and the owner passes no attendee check against oneself
    expect(createMock).toHaveBeenCalledWith(5, 'squad', [5, 6])
  })

  it('refuses a name of only whitespace', async () => {
    const { createMock } = setup()

    const response = await create({ name: '  ', memberIds: [6] })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it("refuses a member who isn't an attendee with notFound", async () => {
    const { createMock } = setup()

    const response = await create({ name: 'squad', memberIds: [6, 99] })

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a member without chatList with notFound', async () => {
    const { createMock } = setup()
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHolderIds',
    ).mockResolvedValue([7])

    const response = await create({ name: 'squad', memberIds: [6] })

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a member who blocked the creator with notFound', async () => {
    const { createMock } = setup()
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'findBlockersOf',
    ).mockResolvedValue([6])

    const response = await create({ name: 'squad', memberIds: [6] })

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a member removed after the check', async () => {
    const { createMock } = setup()
    createMock.mockRejectedValue(new ChatMemberGone())

    const response = await create({ name: 'squad', memberIds: [6] })

    expect(response.statusCode).toBe(404)
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { createMock } = setup()
    mockChatActive(false)

    const response = await create()

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })
})
