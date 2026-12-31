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

const ping = vi.fn<(messageId: number) => Promise<void>>()
const silence = vi.fn<(messageId: number) => void>()
vi.mock('~/composables/utils/useChatSound', () => ({
  default: () => ({ ping, silence }),
}))

// the presence list is not under test here, nobody is in do not disturb
vi.mock('~/composables/usePresence', () => ({
  default: () => ({
    presenceOf: () => undefined,
    onlineIds: new Set<number>(),
  }),
}))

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
  isReadOnly: false,
  ownerFeature: null,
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

type ListAnswer = { conversations: ChatConversation[] } | null

let conversations: ChatConversation[]
let blocks: { id: number; nickname: string }[]
let scope: EffectScope
// The answers of the next list requests, in order; a request past them gets the current conversations.
let nextListAnswers: Promise<ListAnswer>[]

// Holds the next list request until the spec answers it, so a spec can send events while it is on its way.
const holdListAnswer = () => {
  const answer: { resolve: (value: ListAnswer) => void } = {
    resolve: () => undefined,
  }
  nextListAnswers.push(
    new Promise<ListAnswer>((resolve) => {
      answer.resolve = resolve
    }),
  )
  return answer
}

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
    useUser().user.value.mustChangePassword = false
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
    nextListAnswers = []
    ping.mockReset()
    ping.mockResolvedValue()
    silence.mockReset()
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockImplementation((url) => {
      if (url === '/general/chat') {
        return nextListAnswers.shift() ?? Promise.resolve({ conversations })
      }
      if (url === '/profile/chat-blocks') {
        return Promise.resolve(blocks)
      }
      return Promise.resolve(true)
    })
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('loads the count once on start', async () => {
    const { count } = await setup()

    expect(count.value).toBe(3)
    expect(listCalls()).toHaveLength(1)
  })

  describe('ping', () => {
    it('pings for a direct message away from the chat page', async () => {
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })

      expect(ping).toHaveBeenCalledExactlyOnceWith(6)
    })

    it('pings for a room message only with a mention of the viewer', async () => {
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(6),
      })
      expect(ping).not.toHaveBeenCalled()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(7, { mentionedUserIds: [VIEWER_ID] }),
      })
      expect(ping).toHaveBeenCalledExactlyOnceWith(7)
    })

    it('pings for the first message of a conversation it does not know yet', async () => {
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 12,
        message: message(6, { conversationId: 12 }),
      })

      expect(ping).toHaveBeenCalledExactlyOnceWith(6)
    })

    it('does not ping for a blocked author or the own message', async () => {
      blocks = [{ id: 2, nickname: 'Gordon' }]
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(7, { conversationId: 11, authorId: VIEWER_ID }),
      })

      expect(ping).not.toHaveBeenCalled()
    })

    it('leaves the ping to an open chat page', async () => {
      await setup()
      useChatUnreadState().value.pages = 1

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })

      expect(ping).not.toHaveBeenCalled()
    })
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

  it('counts again after the archive of the party emptied the chat', async () => {
    const { count } = await setup()

    conversations = [conversation({ unreadCount: 0 })]
    publishChatEvent({ kind: 'party.archived' })
    await flushPromises()

    expect(count.value).toBe(0)
    expect(listCalls()).toHaveLength(2)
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

  it('asks again for a read that arrived while a refetch was on its way', async () => {
    const { count } = await setup()
    const answer = holdListAnswer()

    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    publishChatEvent({
      kind: 'conversation.read',
      conversationId: 10,
      messageId: 5,
    })
    // The answer was read before the read marker moved, the next one after it.
    answer.resolve({ conversations })
    conversations = [conversation(), conversation({ id: 11, unreadCount: 1 })]
    await flushPromises()

    expect(listCalls()).toHaveLength(3)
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

  it('counts a message again that arrived while a refetch was on its way', async () => {
    const { count } = await setup()
    const answer = holdListAnswer()

    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    // The answer was read before message 6 was sent.
    answer.resolve({ conversations })
    await flushPromises()

    expect(count.value).toBe(4)
  })

  it('does not count a message twice that the refetch already counted', async () => {
    const { count } = await setup()
    const answer = holdListAnswer()

    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    answer.resolve({
      conversations: [
        conversation({ unreadCount: 2 }),
        conversation({ id: 11, unreadCount: 2, lastMessageId: 6 }),
      ],
    })
    await flushPromises()

    expect(count.value).toBe(4)
  })

  it('drops an answer that a chat page opened or closed in the meantime', async () => {
    const { count } = await setup()
    const state = useChatUnreadState()
    const answer = holdListAnswer()

    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    // A chat page opens, writes what it shows and closes again before the answer arrives.
    state.value.pages += 1
    state.value.generation += 1
    state.value.byConversation = {
      10: { unreadCount: 0, lastMessageId: 5, kind: ChatConversationKind.ROOM },
    }
    state.value.pages -= 1
    state.value.generation += 1
    answer.resolve({ conversations })
    await flushPromises()

    expect(count.value).toBe(0)
  })

  it('sends one request and queues one for many messages of unknown conversations', async () => {
    await setup()
    const answer = holdListAnswer()
    const unknownIds = [20, 21, 22, 23, 24]
    const listed = unknownIds.map((id) =>
      conversation({ id, unreadCount: 1, lastMessageId: id }),
    )

    unknownIds.forEach((id) => {
      publishChatEvent({
        kind: 'message.created',
        conversationId: id,
        message: message(id, { conversationId: id }),
      })
    })
    expect(listCalls()).toHaveLength(2)

    answer.resolve({ conversations: [...conversations, ...listed] })
    await flushPromises()

    expect(listCalls()).toHaveLength(2)
  })

  it('asks once more after the answer for a conversation it still lacks', async () => {
    const { count } = await setup()
    const answer = holdListAnswer()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 20,
      message: message(6, { conversationId: 20 }),
    })
    publishChatEvent({
      kind: 'message.created',
      conversationId: 21,
      message: message(7, { conversationId: 21 }),
    })
    conversations = [
      ...conversations,
      conversation({ id: 20, unreadCount: 1, lastMessageId: 6 }),
      conversation({ id: 21, unreadCount: 1, lastMessageId: 7 }),
    ]
    // The first answer was read before conversation 21 existed.
    answer.resolve({ conversations: conversations.slice(0, 3) })
    await flushPromises()

    expect(listCalls()).toHaveLength(3)
    expect(count.value).toBe(5)
  })

  it('asks nothing per message before the first load answered', async () => {
    const answer = holdListAnswer()
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 20,
      message: message(6, { conversationId: 20 }),
    })
    publishChatEvent({
      kind: 'message.created',
      conversationId: 20,
      message: message(7, { conversationId: 20 }),
    })
    answer.resolve({
      conversations: [
        ...conversations,
        conversation({ id: 20, unreadCount: 2, lastMessageId: 7 }),
      ],
    })
    await flushPromises()

    expect(listCalls()).toHaveLength(1)
    expect(count.value).toBe(5)
  })

  it('retries a failed load with a growing wait and no request per message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    nextListAnswers.push(Promise.resolve(null), Promise.resolve(null))
    const { count } = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 20,
      message: message(6, { conversationId: 20 }),
    })
    await flushPromises()
    expect(listCalls()).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()
    expect(listCalls()).toHaveLength(2)

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()
    expect(listCalls()).toHaveLength(2)

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()
    expect(listCalls()).toHaveLength(3)
    expect(count.value).toBe(3)
  })

  it('refetches when a message of a conversation with unread ones is deleted', async () => {
    const { count } = await setup()

    conversations = [conversation({ unreadCount: 1 })]
    publishChatEvent({
      kind: 'message.deleted',
      conversationId: 10,
      messageId: 5,
    })
    await flushPromises()

    expect(listCalls()).toHaveLength(2)
    expect(count.value).toBe(1)
  })

  it('asks nothing when a message of a read conversation is deleted', async () => {
    conversations = [conversation({ unreadCount: 0 })]
    await setup()

    publishChatEvent({
      kind: 'message.deleted',
      conversationId: 10,
      messageId: 5,
    })
    await flushPromises()

    expect(listCalls()).toHaveLength(1)
  })

  it('loads the count and the blocks again when asked to, e.g. after an unblock', async () => {
    const { count } = await setup()

    conversations = [conversation({ unreadCount: 6 })]
    useChatUnreadState().value.refreshRequests += 1
    await nextTick()
    await flushPromises()

    expect(listCalls()).toHaveLength(2)
    expect(count.value).toBe(6)
    expect(
      vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/profile/chat-blocks'),
    ).toHaveLength(2)
  })

  it('asks nothing and shows nothing without the chat', async () => {
    grantPermissions()
    const { count } = await setup()

    expect(count.value).toBe(0)
    expect(listCalls()).toHaveLength(0)
  })

  it('asks nothing while the password has to be changed, and loads once it is', async () => {
    useUser().user.value.mustChangePassword = true
    const { count } = await setup()

    expect(vi.mocked(useApiCall)).not.toHaveBeenCalled()

    useUser().user.value.mustChangePassword = false
    await nextTick()
    await flushPromises()

    expect(listCalls()).toHaveLength(1)
    expect(count.value).toBe(3)
  })

  it('drops the count when the chat is taken away', async () => {
    const { count } = await setup()

    grantPermissions()
    await nextTick()
    await flushPromises()

    expect(count.value).toBe(0)
  })
})
