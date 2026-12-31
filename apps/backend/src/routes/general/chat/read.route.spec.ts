import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
  messageRow,
  mockReadable,
} from '../../../../tests/chat/chatRoutes'
import readRoute from './read.route'

const setup = (stored = messageRow({ conversationId: 7 })) => {
  mockReadable(conversationRow(ChatConversationKind.GROUP, 7))
  vi.spyOn(ChatMessagesRepository.prototype, 'findById').mockResolvedValue(
    stored,
  )
  return vi
    .spyOn(ChatConversationsRepository.prototype, 'markRead')
    .mockResolvedValue(true)
}

const read = async (messageId = 9, prepare = chatLiveUpdates().prepare) =>
  await injectAs(
    readRoute,
    { method: 'POST', url: '/chat/7/read', body: { messageId } },
    ATTENDEE,
    '/chat',
    prepare,
  )

describe('POST /general/chat/:id/read', () => {
  it('should be a chatList route that skips the audit', async () => {
    expect(await configsOf(readRoute)).toEqual([
      {
        method: 'POST',
        config: { name: 'chatList', isPermissionNeeded: true, audit: false },
      },
    ])
  })

  it('marks the message as read', async () => {
    const markMock = setup()

    const response = await read()

    expect(response.statusCode).toBe(200)
    expect(markMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        kind: ChatConversationKind.GROUP,
      }) as unknown,
      ATTENDEE.userId,
      9,
    )
  })

  it("tells only the reader's own sockets, so the badge drops on the other devices", async () => {
    setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')

    const response = await read(9, prepare)

    expect(response.statusCode).toBe(200)
    expect(usersMock).toHaveBeenCalledExactlyOnceWith([ATTENDEE.userId], {
      kind: 'conversation.read',
      conversationId: 7,
      messageId: 9,
    })
    expect(holdersMock).not.toHaveBeenCalled()
  })

  it('tells nobody when the conversation is refused', async () => {
    setup()
    mockReadable(null)
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await read(9, prepare)

    expect(response.statusCode).toBe(404)
    expect(usersMock).not.toHaveBeenCalled()
  })

  it('answers 404 and tells nobody when the room was deleted before the marker moved', async () => {
    setup().mockResolvedValue(false)
    const { liveUpdates, prepare } = chatLiveUpdates()
    const usersMock = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await read(9, prepare)

    expect(response.statusCode).toBe(404)
    expect(usersMock).not.toHaveBeenCalled()
  })

  it('never moves the marker backwards', async () => {
    // The repository's upsert keeps the greatest id, so the route hands over any id and never lowers the marker itself.
    const markMock = setup(messageRow({ id: 2, conversationId: 7 }))

    const response = await read(2)

    expect(response.statusCode).toBe(200)
    expect(markMock).toHaveBeenCalledTimes(1)
    expect(markMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 7 }) as unknown,
      ATTENDEE.userId,
      2,
    )
  })

  it('refuses a message of another conversation', async () => {
    const markMock = setup(messageRow({ conversationId: 99 }))

    const response = await read()

    expect(response.statusCode).toBe(404)
    expect(markMock).not.toHaveBeenCalled()
  })

  it("refuses a conversation the viewer can't read", async () => {
    const markMock = setup()
    mockReadable(null)

    const response = await read()

    expect(response.statusCode).toBe(404)
    expect(markMock).not.toHaveBeenCalled()
  })
})
