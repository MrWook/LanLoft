import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import chatConversation from '../../../../tests/chat/chatConversation'
import { configsOf } from '../../../../tests/chat/chatRoutes'
import listChatRoute from './list.route'

describe('GET /general/chat', () => {
  it('should need the chatList permission', async () => {
    expect(await configsOf(listChatRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'chatList', isPermissionNeeded: true },
      },
    ])
  })

  it('returns isReadOnly per room', async () => {
    const conversations = [
      {
        ...chatConversation(1, ChatConversationKind.ROOM, []),
        isReadOnly: true,
      },
      chatConversation(2, ChatConversationKind.ROOM, []),
    ]
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findForUser',
    ).mockResolvedValue(conversations)

    const response = await injectAs(
      listChatRoute,
      { method: 'GET', url: '/chat' },
      ATTENDEE,
      '/chat',
    )

    expect(
      response
        .json<{ conversations: { isReadOnly: boolean }[] }>()
        .conversations.map((conversation) => conversation.isReadOnly),
    ).toEqual([true, false])
  })

  it("lists the viewer's conversations", async () => {
    const conversations = [
      chatConversation(1, ChatConversationKind.ROOM, []),
      chatConversation(7, ChatConversationKind.GROUP, [5, 6]),
    ]
    const findMock = vi
      .spyOn(ChatConversationsRepository.prototype, 'findForUser')
      .mockResolvedValue(conversations)

    const response = await injectAs(
      listChatRoute,
      { method: 'GET', url: '/chat' },
      ATTENDEE,
      '/chat',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<{ conversations: unknown }>()).toEqual({
      conversations,
    })
    expect(findMock).toHaveBeenCalledWith(ATTENDEE.userId)
  })
})
