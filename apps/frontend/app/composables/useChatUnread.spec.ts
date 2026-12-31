// @vitest-environment jsdom
import { effectScope, nextTick, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  CHAT_UNREAD_CAP,
  ChatConversationKind,
  type ChatConversation,
  type ChatMessage,
} from '@repo/shared/src/api/general/chat/chat.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  publishChatEvent,
  publishLiveUpdatesReconnect,
} from '~~/tests/utils/liveUpdates'
import useChatUnread, { useChatUnreadState } from './useChatUnread'

vi.mock('~/composables/utils/useApiCall')

const VIEWER_ID = 1

const conversation = (
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: 10,
  kind: ChatConversationKind.ROOM,
  name: 'General',
  partnerId: null,
  ownerId: null,
  isFeatureOwned: false,
  memberIds: [],
  unreadCount: 0,
  mentionCount: 0,
  lastMessageId: 5,
  lastReadMessageId: 5,
  ...overrides,
})

const message = (
  id: number,
  overrides: Partial<ChatMessage> = {},
): ChatMessage => ({
  id,
  conversationId: 10,
  authorId: 2,
  authorNickname: 'Gordon',
  body: `message ${id}`,
  createdAt: '2019-11-22T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
  ...overrides,
})

let conversations: ChatConversation[]
let blocks: { id: number; nickname: string }[]
let scope: EffectScope

const listCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(
      ([url, options]) =>
        url === '/general/chat' && (options.method ?? 'get') === 'get',
    )

const setup = async () => {
  const unread = scope.run(() => useChatUnread())
  if (unread === undefined) {
    throw new Error('The scope did not run')
  }
  await flushPromises()
  return unread
}

describe('useChatUnread', () => {
  beforeEach(() => {
    scope = effectScope()
    grantPermissions('chatList', 'chatBlocks')
    useUser().user.value.userId = VIEWER_ID
    conversations = [
      conversation({ unreadCount: 2 }),
      conversation({
        id: 11,
        kind: ChatConversationKind.DIRECT,
        name: null,
        partnerId: 2,
        unreadCount: 1,
      }),
    ]
    blocks = []
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockImplementation((url) => {
      if (url === '/general/chat') {
        return Promise.resolve({ conversations })
      }
      if (url === '/profile/chat-blocks') {
        return Promise.resolve(blocks)
      }
      return Promise.resolve(true)
    })
  })

  afterEach(() => {
    scope.stop()
  })

  it('loads the count once on start', async () => {
    const { count } = await setup()

    expect(count.value).toBe(3)
    expect(listCalls()).toHaveLength(1)
  })

  it('counts a created message locally without a request', async () => {
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    await flushPromises()

    expect(count.value).toBe(4)
    expect(listCalls()).toHaveLength(1)
  })

  it('caps the count of a conversation like the server', async () => {
    conversations = [conversation({ unreadCount: CHAT_UNREAD_CAP + 1 })]
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(6),
    })
    await flushPromises()

    expect(count.value).toBe(CHAT_UNREAD_CAP + 1)
  })

  it('clears a conversation on an own message, since sending reads it', async () => {
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(6, { authorId: VIEWER_ID }),
    })
    await flushPromises()

    expect(count.value).toBe(1)
  })

  it('leaves out a blocked author like the server', async () => {
    blocks = [{ id: 2, nickname: 'Gordon' }]
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(6),
    })
    await flushPromises()

    expect(count.value).toBe(3)
  })

  it('refetches for a message of a conversation it does not know', async () => {
    const { count } = await setup()
    conversations = [...conversations, conversation({ id: 12, unreadCount: 1 })]

    publishChatEvent({
      kind: 'message.created',
      conversationId: 12,
      message: message(6, { conversationId: 12 }),
    })
    await flushPromises()

    expect(listCalls()).toHaveLength(2)
    expect(count.value).toBe(4)
  })

  it('refetches on conversation.changed and after a reconnect', async () => {
    const { count } = await setup()

    conversations = [conversation({ unreadCount: 7 })]
    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    await flushPromises()
    expect(count.value).toBe(7)

    conversations = [conversation({ unreadCount: 4 })]
    publishLiveUpdatesReconnect()
    await flushPromises()
    expect(count.value).toBe(4)
    expect(listCalls()).toHaveLength(3)
  })

  it('clears a conversation the viewer read on another device', async () => {
    const { count } = await setup()

    publishChatEvent({
      kind: 'conversation.read',
      conversationId: 10,
      messageId: 5,
    })
    await flushPromises()

    expect(count.value).toBe(1)
    expect(listCalls()).toHaveLength(1)
  })

  it('refetches when the other device read only part of a conversation', async () => {
    const { count } = await setup()

    conversations = [conversation({ unreadCount: 1 })]
    publishChatEvent({
      kind: 'conversation.read',
      conversationId: 10,
      messageId: 4,
    })
    await flushPromises()

    expect(listCalls()).toHaveLength(2)
    expect(count.value).toBe(1)
  })

  it('leaves the events to an open chat page, which knows what is on screen', async () => {
    const { count } = await setup()
    useChatUnreadState().value.pages = 1

    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    await flushPromises()

    expect(count.value).toBe(3)
    expect(listCalls()).toHaveLength(1)
  })

  it('asks nothing and shows nothing without the chat', async () => {
    grantPermissions()
    const { count } = await setup()

    expect(count.value).toBe(0)
    expect(listCalls()).toHaveLength(0)
  })

  it('drops the count when the chat is taken away', async () => {
    const { count } = await setup()

    grantPermissions()
    await nextTick()
    await flushPromises()

    expect(count.value).toBe(0)
  })
})
