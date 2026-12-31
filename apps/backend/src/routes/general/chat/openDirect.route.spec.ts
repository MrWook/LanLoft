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
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  attendeeEntry,
  chatLiveUpdates,
  configsOf,
  conversationRow,
  mockChatActive,
} from '../../../../tests/chat/chatRoutes'
import openDirectRoute from './openDirect.route'

const direct = (
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: 7,
  kind: ChatConversationKind.DIRECT,
  name: null,
  partnerId: 6,
  ownerId: null,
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
  ])
  vi.spyOn(PermissionsRepository.prototype, 'findHolderIds').mockResolvedValue([
    6,
  ])
  vi.spyOn(
    ChatBlocksRepository.prototype,
    'isBlockedEitherWay',
  ).mockResolvedValue(false)
  vi.spyOn(ChatBlocksRepository.prototype, 'findBlockersOf').mockResolvedValue(
    [],
  )
  const openMock = vi
    .spyOn(ChatConversationsRepository.prototype, 'findOrCreateDirect')
    .mockResolvedValue(conversationRow(ChatConversationKind.DIRECT, 7))
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findForUser',
  ).mockResolvedValue([direct()])
  return { openMock }
}

const open = async (userId: number, prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    openDirectRoute,
    { method: 'POST', url: '/chat/direct', body: { userId } },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('POST /general/chat/direct', () => {
  it('should need the chatWrite permission and skip the audit', async () => {
    const [{ method, config }] = await configsOf(openDirectRoute)

    expect(method).toBe('POST')
    expect(config).toMatchObject({
      name: 'chatWrite',
      isPermissionNeeded: true,
    })
    expect(config).toMatchObject({ audit: false })
  })

  it('opens the existing direct message instead of a second', async () => {
    const { openMock } = setup()

    const first = await open(6)
    const second = await open(6)

    expect(first.statusCode).toBe(200)
    expect(first.json<unknown>()).toEqual(direct())
    expect(second.json<unknown>()).toEqual(direct())
    expect(openMock).toHaveBeenCalledTimes(2)
    expect(openMock).toHaveBeenCalledWith(5, 6)
  })

  it('sends conversation.changed only to the opener, so an empty direct message tells the partner nothing', async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await open(6, prepare)

    expect(usersMock).toHaveBeenCalledTimes(1)
    expect(usersMock).toHaveBeenCalledWith([5], {
      kind: 'conversation.changed',
      conversationId: 7,
    })
  })

  it('answers notFound for oneself', async () => {
    const { openMock } = setup()

    const response = await open(5)

    expect(response.statusCode).toBe(404)
    expect(openMock).not.toHaveBeenCalled()
  })

  it("answers notFound for a user who isn't an attendee", async () => {
    const { openMock } = setup()

    const response = await open(99)

    expect(response.statusCode).toBe(404)
    expect(openMock).not.toHaveBeenCalled()
  })

  it('answers notFound for an attendee without chatList', async () => {
    const { openMock } = setup()
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHolderIds',
    ).mockResolvedValue([])

    const response = await open(6)

    expect(response.statusCode).toBe(404)
    expect(openMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a block either way', async () => {
    const { openMock } = setup()
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'isBlockedEitherWay',
    ).mockResolvedValue(true)

    const response = await open(6)

    expect(response.statusCode).toBe(404)
    expect(openMock).not.toHaveBeenCalled()
  })

  it('answers notFound for a partner removed after the check', async () => {
    const { openMock } = setup()
    openMock.mockRejectedValue(new ChatMemberGone())

    const response = await open(6)

    expect(response.statusCode).toBe(404)
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { openMock } = setup()
    mockChatActive(false)

    const response = await open(6)

    expect(response.statusCode).toBe(404)
    expect(openMock).not.toHaveBeenCalled()
  })
})
