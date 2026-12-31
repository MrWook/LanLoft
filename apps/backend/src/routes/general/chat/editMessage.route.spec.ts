import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  chatMessage,
  configsOf,
  conversationRow,
  messageRow,
  mockChatActive,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import editRoute from './editMessage.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const OTHER_MEMBER = { ...ATTENDEE, userId: 6 }

const setup = (stored = messageRow({ conversationId: 7 })) => {
  mockChatActive()
  mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findMemberIds',
  ).mockResolvedValue([5, 6])
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    stored,
  )
  const editMock = vi
    .spyOn(ChatMessagesRepository.prototype, 'edit')
    .mockResolvedValue()
  const edited = chatMessage({
    conversationId: 7,
    body: 'new',
    editedAt: '2026-12-22T11:00:00.000Z',
    mentionedUserIds: [6],
  })
  vi.spyOn(ChatMessagesRepository.prototype, 'toChatMessage').mockResolvedValue(
    edited,
  )
  return { editMock, edited }
}

const edit = async (
  user = ATTENDEE,
  body = { body: 'new' },
  prepare = chatLiveUpdates().prepare,
  messageId = 9,
) =>
  await injectAs(
    editRoute,
    { method: 'PATCH', url: `/chat/7/messages/${messageId}`, body },
    user,
    '/chat',
    prepare,
  )

describe('PATCH /general/chat/:id/messages/:messageId', () => {
  it('should need the chatWrite permission and skip the audit', async () => {
    expect(await configsOf(editRoute)).toEqual([
      {
        method: 'PATCH',
        config: { name: 'chatWrite', isPermissionNeeded: true, audit: false },
      },
    ])
  })

  it('lets only the author edit', async () => {
    const { editMock, edited } = setup()

    const refused = await edit(OTHER_MEMBER)
    expect(refused.statusCode).toBe(403)
    expect(refused.json<ErrorBody>().code).toBe(ErrorCodes.accessDenied)
    expect(editMock).not.toHaveBeenCalled()

    const response = await edit()
    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual(edited)
    expect(editMock).toHaveBeenCalledWith(9, 'new')
  })

  it('refuses a deleted message', async () => {
    const { editMock } = setup(
      messageRow({ conversationId: 7, body: '', deletedAt: new Date() }),
    )

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses an edit in a direct message with a block', async () => {
    const { editMock } = setup()
    mockReadable(conversationRow(ChatConversationKind.DIRECT, 7))
    vi.spyOn(
      ChatBlocksRepository.prototype,
      'isBlockedEitherWay',
    ).mockResolvedValue(true)

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses a message of another conversation', async () => {
    const { editMock } = setup(messageRow({ conversationId: 99 }))

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('answers notFound while the chat menu entry is inactive', async () => {
    const { editMock } = setup()
    mockChatActive(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('refuses a body of only whitespace', async () => {
    const { editMock } = setup()

    const response = await edit(ATTENDEE, { body: '  ' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('lets a non-moderator edit an older message', async () => {
    const { editMock } = setup()
    mockReadable({
      ...conversationRow(ChatConversationKind.ROOM, 7),
      isReadOnly: true,
    })

    const response = await edit()

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(9, 'new')
  })

  it('sends message.edited and keeps the stored mentions', async () => {
    const { editMock, edited } = setup()
    const createMock = vi.spyOn(ChatMessagesRepository.prototype, 'create')
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    await edit(ATTENDEE, { body: ' new <@6> ' }, prepare)

    // The repository's edit takes no mentions, so the stored ones stay
    expect(editMock).toHaveBeenCalledWith(9, 'new <@6>')
    expect(createMock).not.toHaveBeenCalled()
    expect(usersMock).toHaveBeenCalledWith([5, 6], {
      kind: 'message.edited',
      conversationId: 7,
      message: edited,
    })
  })
})
