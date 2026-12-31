// @vitest-environment jsdom
import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHAT_PAGE_LIMIT,
  ChatConversationKind,
  type ChatConversation,
  type ChatMessage,
  type ChatPin,
} from '@repo/shared/src/api/general/chat/chat.schema'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  publishChatEvent,
  publishLiveUpdate,
  publishLiveUpdatesReconnect,
} from '~~/tests/utils/liveUpdates'
import useUser from '~/composables/useUser'
import { useChatUnreadState } from '~/composables/useChatUnread'
import useChat from './useChat'

vi.mock('~/composables/utils/useApiCall')

const ping = vi.fn<(messageId: number) => Promise<void>>()
const silence = vi.fn<(messageId: number) => void>()
vi.mock('~/composables/utils/useChatSound', () => ({
  default: () => ({ ping, silence }),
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
  lastMessageId: null,
  lastReadMessageId: null,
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

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => message(from + index))

const preferences = (
  overrides: Partial<NotificationPreferencesPayload> = {},
): NotificationPreferencesPayload => ({
  mutedAreas: [],
  quietHours: { mode: QuietHoursMode.OFF },
  defaultQuietHours: null,
  ...overrides,
})

interface Server {
  conversations: ChatConversation[]
  blocks: { id: number; nickname: string }[]
  preferences: NotificationPreferencesPayload
  // answers of a message query by its key, e.g. "10 latest", "10 after=51"
  pages: Partial<Record<string, ChatMessage[]>>
  pins: ChatPin[]
}

let server: Server

const queryKey = (url: string, query: Record<string, unknown> = {}) => {
  const [, id] = /\/general\/chat\/(\d+)\/messages$/.exec(url) ?? []
  const [name, value] = Object.entries(query).at(0) ?? ['latest', '']
  return `${id} ${name}${value === '' ? '' : `=${String(value)}`}`
}

const mockServer = () => {
  vi.mocked(useApiCall).mockImplementation((url, options) => {
    const method = options.method ?? 'get'
    if (method === 'get' && url === '/general/chat') {
      return Promise.resolve({ conversations: server.conversations })
    }
    if (url === '/general/chat/presence') {
      return Promise.resolve({
        presences: [{ userId: 2, state: 'online', doNotDisturb: false }],
      })
    }
    if (url === '/general/chat/users') {
      return Promise.resolve({
        users: [{ id: 2, nickname: 'Gordon' }],
        viewer: { id: 1, nickname: 'Me' },
      })
    }
    if (url === '/profile/chat-blocks' && method === 'get') {
      return Promise.resolve(server.blocks)
    }
    if (url === '/profile/notifications') {
      return Promise.resolve(server.preferences)
    }
    if (method === 'get' && url.endsWith('/messages')) {
      const page = server.pages[queryKey(url, options.query)]
      return Promise.resolve(
        page ? { messages: page, pins: server.pins } : null,
      )
    }
    return Promise.resolve(true)
  })
}

const callsTo = (url: string, method: string) =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(
      ([calledUrl, options]) =>
        calledUrl === url && (options.method ?? 'get') === method,
    )

// useChat registers its listeners in the effect scope it runs in
let scope = effectScope()
const setup = async () => {
  const chat = scope.run(() => useChat())
  if (chat === undefined) {
    throw new Error('The scope did not run')
  }
  await chat.ready
  return chat
}

const setVisibility = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
}

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('useChat', () => {
  beforeEach(() => {
    scope = effectScope()
    vi.mocked(useApiCall).mockReset()
    ping.mockReset()
    ping.mockResolvedValue()
    silence.mockReset()
    setVisibility('visible')
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    grantPermissions('chatList', 'chatBlocks', 'profileNotificationsDetail')
    useUser().user.value.userId = VIEWER_ID
    server = {
      conversations: [
        conversation(),
        conversation({
          id: 11,
          kind: ChatConversationKind.DIRECT,
          name: null,
          partnerId: 2,
        }),
      ],
      blocks: [],
      preferences: preferences(),
      pages: { '10 latest': range(1, 3) },
      pins: [],
    }
    mockServer()
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
  })

  it('appends a created message of the open conversation', async () => {
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(4),
    })
    await flush()

    expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3, 4])
  })

  it('replaces an edited one', async () => {
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.edited',
      conversationId: 10,
      message: message(2, {
        body: 'fixed',
        editedAt: '2019-11-22T10:05:00.000Z',
      }),
    })
    await flush()

    expect($chat.messages.value.map(({ body }) => body)).toEqual([
      'message 1',
      'fixed',
      'message 3',
    ])
  })

  it('shows a deleted one as deleted', async () => {
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.deleted',
      conversationId: 10,
      messageId: 2,
    })
    await flush()

    const deleted = $chat.messages.value.find(({ id }) => id === 2)
    expect(deleted?.body).toBe('')
    expect(deleted?.deletedAt).not.toBeNull()
  })

  it('replaces the reactions as a whole', async () => {
    server.pages['10 latest'] = [
      message(1, { reactions: [{ emoji: 'a', userIds: [2] }] }),
    ]
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'reactions.changed',
      conversationId: 10,
      messageId: 1,
      reactions: [{ emoji: 'b', userIds: [2, 3] }],
    })
    await flush()

    expect($chat.messages.value.at(0)?.reactions).toEqual([
      { emoji: 'b', userIds: [2, 3] },
    ])
  })

  it('catches up page by page after a reconnect', async () => {
    server.pages['10 latest'] = range(1, 1)
    server.pages['10 after=1'] = range(2, 51)
    server.pages['10 after=51'] = range(52, 54)
    const $chat = await setup()
    await $chat.open(10)

    publishLiveUpdatesReconnect()
    await vi.waitFor(() => {
      expect($chat.messages.value).toHaveLength(54)
    })

    expect($chat.messages.value.map(({ id }) => id)).toEqual(
      Array.from({ length: 54 }, (_, index) => index + 1),
    )
    expect(CHAT_PAGE_LIMIT).toBe(50)
    expect(callsTo('/general/chat', 'get').length).toBeGreaterThan(1)
  })

  it('loads the users again when an attendee joins', async () => {
    const $chat = await setup()
    expect(callsTo('/general/chat/users', 'get')).toHaveLength(1)
    const answer = vi.mocked(useApiCall).getMockImplementation()
    vi.mocked(useApiCall).mockImplementation((url, options) =>
      url === '/general/chat/users'
        ? Promise.resolve({
            users: [
              { id: 2, nickname: 'Gordon' },
              { id: 3, nickname: 'Alyx' },
            ],
            viewer: { id: 1, nickname: 'Me' },
          })
        : (answer?.(url, options) ?? Promise.resolve(null)),
    )

    publishLiveUpdate(LiveUpdateTopic.ATTENDEES)

    await vi.waitFor(() => {
      expect($chat.users.value.map(({ id }) => id)).toEqual([2, 3])
    })
  })

  it('loads the users again after a reconnect', async () => {
    await setup()

    publishLiveUpdatesReconnect()
    await flush()

    expect(callsTo('/general/chat/users', 'get')).toHaveLength(2)
  })

  describe('ping', () => {
    it('pings for a direct message but not for a room message without a mention', async () => {
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(5),
      })
      await flush()
      expect(ping).not.toHaveBeenCalled()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()
      expect(ping).toHaveBeenCalledExactlyOnceWith(6)

      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(7, { mentionedUserIds: [VIEWER_ID] }),
      })
      await flush()
      expect(ping).toHaveBeenLastCalledWith(7)
    })

    it('does not ping for the open conversation in a visible tab', async () => {
      const $chat = await setup()
      await $chat.open(11)

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()

      expect(ping).not.toHaveBeenCalled()
      expect(silence).toHaveBeenCalledExactlyOnceWith(6)
    })

    it('pings for the open conversation in a visible window without the focus', async () => {
      const $chat = await setup()
      await $chat.open(11)
      vi.spyOn(document, 'hasFocus').mockReturnValue(false)

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()

      expect(ping).toHaveBeenCalledExactlyOnceWith(6)
      expect(silence).not.toHaveBeenCalled()
    })

    it('pings for the open conversation in a hidden tab', async () => {
      const $chat = await setup()
      await $chat.open(11)
      setVisibility('hidden')

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()

      expect(ping).toHaveBeenCalledExactlyOnceWith(6)
    })

    it('does not ping for a blocked author', async () => {
      server.blocks = [{ id: 2, nickname: 'Gordon' }]
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()

      expect(ping).not.toHaveBeenCalled()
    })

    it('does not ping for the own message', async () => {
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11, authorId: VIEWER_ID }),
      })
      await flush()

      expect(ping).not.toHaveBeenCalled()
    })

    it('does not ping while the chat area is muted', async () => {
      server.preferences = preferences({ mutedAreas: [NotificationArea.CHAT] })
      await setup()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 11,
        message: message(6, { conversationId: 11 }),
      })
      await flush()

      expect(ping).not.toHaveBeenCalled()
    })

    it('does not ping during quiet hours', async () => {
      // the whole day is the night, so the test doesn't depend on the clock
      server.preferences = preferences({
        quietHours: {
          mode: QuietHoursMode.CUSTOM,
          start: '00:00',
          end: '23:59',
        },
      })
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2019-11-22T10:00:00.000Z'))
      try {
        await setup()

        publishChatEvent({
          kind: 'message.created',
          conversationId: 11,
          message: message(6, { conversationId: 11 }),
        })
        await flush()
      } finally {
        vi.useRealTimers()
      }

      expect(ping).not.toHaveBeenCalled()
    })
  })

  it('counts an unread message of another conversation locally', async () => {
    const $chat = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    await flush()

    expect(
      $chat.conversations.value.find(({ id }) => id === 11)?.unreadCount,
    ).toBe(1)
    expect($chat.totalUnread.value).toBe(1)
  })

  it('does not count a message of a blocked author, like the server', async () => {
    server.blocks = [{ id: 2, nickname: 'Gordon' }]
    const $chat = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    await flush()

    expect($chat.totalUnread.value).toBe(0)
  })

  it('clears a conversation on an own message, since sending reads it', async () => {
    server.conversations = [conversation({ unreadCount: 2, lastMessageId: 5 })]
    const $chat = await setup()

    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(6, { authorId: VIEWER_ID }),
    })
    await flush()

    expect($chat.totalUnread.value).toBe(0)
  })

  it('clears a conversation read on another device', async () => {
    server.conversations = [conversation({ unreadCount: 2, lastMessageId: 5 })]
    const $chat = await setup()

    publishChatEvent({
      kind: 'conversation.read',
      conversationId: 10,
      messageId: 5,
    })
    await flush()

    expect($chat.totalUnread.value).toBe(0)
  })

  it('loads the sidebar again when marking read fails', async () => {
    server.conversations = [conversation({ unreadCount: 3, lastMessageId: 3 })]
    const answer = vi.mocked(useApiCall).getMockImplementation()
    vi.mocked(useApiCall).mockImplementation((url, options) =>
      url === '/general/chat/10/read'
        ? Promise.resolve(null)
        : (answer?.(url, options) ?? Promise.resolve(null)),
    )
    const $chat = await setup()
    await $chat.open(10)
    const before = callsTo('/general/chat', 'get').length

    await $chat.setAtBottom(true)
    await flush()

    expect(callsTo('/general/chat', 'get')).toHaveLength(before + 1)
    expect($chat.totalUnread.value).toBe(3)
  })

  it('keeps the badge while the page is open and hands it back when it closes', async () => {
    server.blocks = [{ id: 3, nickname: 'Alyx' }]
    const $chat = await setup()
    const shared = useChatUnreadState()
    expect(shared.value.pages).toBe(1)
    // A badge's answer asked for before the page opened is dropped.
    expect(shared.value.generation).toBe(1)

    publishChatEvent({
      kind: 'message.created',
      conversationId: 11,
      message: message(6, { conversationId: 11 }),
    })
    await flush()

    expect($chat.totalUnread.value).toBe(1)
    expect(shared.value.byConversation[11]).toEqual({
      kind: ChatConversationKind.DIRECT,
      unreadCount: 1,
      lastMessageId: 6,
    })
    expect(shared.value.blockedIds).toEqual([3])

    scope.stop()
    expect(shared.value.pages).toBe(0)
    expect(shared.value.generation).toBe(2)
  })

  it('refetches the sidebar on conversation.changed', async () => {
    const $chat = await setup()
    const before = callsTo('/general/chat', 'get').length

    server.conversations = [conversation({ name: 'Renamed' })]
    publishChatEvent({ kind: 'conversation.changed', conversationId: 10 })
    await vi.waitFor(() => {
      expect($chat.conversations.value).toHaveLength(1)
    })

    expect(callsTo('/general/chat', 'get')).toHaveLength(before + 1)
    expect($chat.conversations.value.at(0)?.name).toBe('Renamed')
  })

  describe('after the archive of the party', () => {
    it('empties the open chat room, which stays', async () => {
      const $chat = await setup()
      await $chat.open(10)

      server.conversations = [conversation()]
      server.pages['10 latest'] = []
      publishChatEvent({ kind: 'party.archived' })
      await vi.waitFor(() => {
        expect($chat.messages.value).toEqual([])
      })

      expect($chat.openId.value).toBe(10)
      expect($chat.conversations.value.map(({ id }) => id)).toEqual([10])
    })

    it('closes an open direct message, which was deleted', async () => {
      server.pages['11 latest'] = [message(5, { conversationId: 11 })]
      const $chat = await setup()
      await $chat.open(11)

      server.conversations = [conversation()]
      publishChatEvent({ kind: 'party.archived' })
      await vi.waitFor(() => {
        expect($chat.openId.value).toBeNull()
      })

      expect($chat.messages.value).toEqual([])
      expect(useChatUnreadState().value.byConversation).toEqual({
        10: {
          kind: ChatConversationKind.ROOM,
          unreadCount: 0,
          lastMessageId: null,
        },
      })
    })
  })

  it('jumps to an older message by loading pages until it is there', async () => {
    server.pages['10 latest'] = range(101, 150)
    server.pages['10 before=101'] = range(51, 100)
    server.pages['10 before=51'] = range(1, 50)
    const $chat = await setup()
    await $chat.open(10)
    expect($chat.hasOlder.value).toBe(true)

    await $chat.jumpTo(30)

    expect($chat.messages.value.some(({ id }) => id === 30)).toBe(true)
    expect($chat.messages.value).toHaveLength(150)
    expect(callsTo('/general/chat/10/messages', 'get')).toHaveLength(3)
  })

  it('keeps an event that arrives while the conversation loads', async () => {
    const $chat = await setup()
    const answer = vi.mocked(useApiCall).getMockImplementation()
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      const response = await answer?.(url, options)
      if (url === '/general/chat/10/messages') {
        await held
      }
      return response ?? null
    })

    const opening = $chat.open(10)
    publishChatEvent({
      kind: 'message.created',
      conversationId: 10,
      message: message(4),
    })
    await flush()
    release()
    await opening

    expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3, 4])
  })

  it('does not mark a newly opened conversation read before setAtBottom', async () => {
    server.pages['11 latest'] = [message(20, { conversationId: 11 })]
    const $chat = await setup()
    await $chat.open(10)
    await $chat.setAtBottom(true)
    expect(callsTo('/general/chat/10/read', 'post')).toHaveLength(1)

    await $chat.open(11)
    expect(callsTo('/general/chat/11/read', 'post')).toHaveLength(0)

    await $chat.setAtBottom(true)
    expect(callsTo('/general/chat/11/read', 'post')).toHaveLength(1)
  })

  it('counts a message of an unknown conversation once', async () => {
    const $chat = await setup()
    server.conversations = [
      ...server.conversations,
      conversation({
        id: 12,
        kind: ChatConversationKind.DIRECT,
        name: null,
        partnerId: 3,
        unreadCount: 1,
      }),
    ]

    publishChatEvent({
      kind: 'message.created',
      conversationId: 12,
      message: message(30, { conversationId: 12, authorId: 3 }),
    })
    await vi.waitFor(() => {
      expect($chat.conversations.value).toHaveLength(3)
    })
    await flush()

    expect(
      $chat.conversations.value.find(({ id }) => id === 12)?.unreadCount,
    ).toBe(1)
  })

  it('marks read only while visible', async () => {
    const $chat = await setup()
    setVisibility('hidden')
    await $chat.open(10)
    await $chat.setAtBottom(true)
    expect(callsTo('/general/chat/10/read', 'post')).toHaveLength(0)

    setVisibility('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => {
      expect(callsTo('/general/chat/10/read', 'post')).toHaveLength(1)
    })

    expect(callsTo('/general/chat/10/read', 'post').at(0)?.[1].body).toEqual({
      messageId: 3,
    })
  })

  it('says that a send failed, so the composer keeps the text', async () => {
    const $chat = await setup()
    await $chat.open(10)
    const answer = vi.mocked(useApiCall).getMockImplementation()
    vi.mocked(useApiCall).mockImplementation((url, options) =>
      url === '/general/chat/10/messages' && options.method === 'post'
        ? Promise.resolve(null)
        : (answer?.(url, options) ?? Promise.resolve(null)),
    )

    const isSent = await $chat.send('hi')

    expect(isSent).toBe(false)
    expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3])
  })

  it('sends a reply with the ping flag and reacts with the right method', async () => {
    server.pages['10 latest'] = [
      message(1, { reactions: [{ emoji: 'a', userIds: [VIEWER_ID] }] }),
    ]
    const $chat = await setup()
    await $chat.open(10)

    const isSent = await $chat.send('hi', { messageId: 1, ping: false })
    expect(isSent).toBe(true)
    await $chat.toggleReaction(1, 'a')
    await $chat.toggleReaction(1, 'b')

    expect(
      callsTo('/general/chat/10/messages', 'post').at(0)?.[1].body,
    ).toEqual({
      body: 'hi',
      replyToMessageId: 1,
      pingReplied: false,
    })
    expect(
      callsTo('/general/chat/10/messages/1/reactions/a', 'delete'),
    ).toHaveLength(1)
    expect(
      callsTo('/general/chat/10/messages/1/reactions/b', 'put'),
    ).toHaveLength(1)
  })

  const pinOf = (messageId: number, body = `body ${messageId}`): ChatPin => ({
    messageId,
    body,
    authorId: 2,
    authorName: 'Gordon',
    pinnedAt: '2026-01-01T10:00:00.000Z',
    pinnedByName: 'Me',
  })

  it('adds a pin on message.pinned', async () => {
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.pinned',
      conversationId: 10,
      pin: pinOf(2),
    })
    publishChatEvent({
      kind: 'message.pinned',
      conversationId: 10,
      pin: pinOf(3),
    })
    publishChatEvent({
      kind: 'message.pinned',
      conversationId: 10,
      pin: pinOf(3),
    })
    publishChatEvent({
      kind: 'message.pinned',
      conversationId: 11,
      pin: pinOf(9),
    })
    await flush()

    expect($chat.pins.value.map(({ messageId }) => messageId)).toEqual([3, 2])
  })

  it('removes a pin on message.unpinned', async () => {
    server.pins = [pinOf(2), pinOf(1)]
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.unpinned',
      conversationId: 10,
      messageId: 2,
    })
    await flush()

    expect($chat.pins.value.map(({ messageId }) => messageId)).toEqual([1])
  })

  it('updates the body of a pin on message.edited', async () => {
    server.pins = [pinOf(2)]
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.edited',
      conversationId: 10,
      message: message(2, { body: 'changed' }),
    })
    await flush()

    expect($chat.pins.value.at(0)?.body).toBe('changed')
  })

  it('drops a pin on message.deleted', async () => {
    server.pins = [pinOf(2)]
    const $chat = await setup()
    await $chat.open(10)

    publishChatEvent({
      kind: 'message.deleted',
      conversationId: 10,
      messageId: 2,
    })
    await flush()

    expect($chat.pins.value).toEqual([])
  })

  it('pins and unpins with the right method', async () => {
    const $chat = await setup()
    await $chat.open(10)

    await $chat.pin(2)
    await $chat.unpin(2)

    expect(callsTo('/general/chat/messages/2/pin', 'put')).toHaveLength(1)
    expect(callsTo('/general/chat/messages/2/pin', 'delete')).toHaveLength(1)
  })

  it('opens a conversation around a message', async () => {
    server.pages['10 around=2'] = range(1, 3)
    const $chat = await setup()

    await $chat.openAt(10, 2)

    expect($chat.openId.value).toBe(10)
    expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3])
    expect($chat.hasNewer.value).toBe(false)
  })

  describe('while a jump loads', () => {
    interface Payload {
      messages: ChatMessage[]
      pins: ChatPin[]
    }

    // answers every request as the server mock does, except the around page, which waits for the spec
    const holdAround = () => {
      const answer: { resolve: (payload: Payload | null) => void } = {
        resolve: () => {
          throw new Error('The around page was not requested')
        },
      }
      const answered = vi.mocked(useApiCall).getMockImplementation()
      vi.mocked(useApiCall).mockImplementation((url, options, ...rest) => {
        if (options.query?.around !== undefined) {
          return new Promise((resolve) => {
            answer.resolve = resolve
          })
        }
        return answered?.(url, options, ...rest) ?? Promise.resolve(null)
      })
      return answer
    }

    it('neither appends a live message nor leaves a gap behind it', async () => {
      server.pages['10 around=100'] = range(75, 124)
      server.pages['10 after=124'] = range(125, 130)
      const $chat = await setup()
      await $chat.open(10)
      const answer = holdAround()

      const jumping = $chat.openAt(10, 100)
      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(999),
      })
      await flush()
      answer.resolve({ messages: range(75, 124), pins: [] })
      await jumping

      expect($chat.messages.value.some(({ id }) => id === 999)).toBe(false)
      expect($chat.hasNewer.value).toBe(true)
      await $chat.loadNewer()
      expect($chat.messages.value.at(-1)?.id).toBe(130)
    })

    it('fetches the end when the window ends the conversation and a message came meanwhile', async () => {
      server.pages['10 latest'] = [message(50)]
      server.pages['10 around=2'] = range(1, 3)
      server.pages['10 after=3'] = [message(4)]
      const $chat = await setup()
      await $chat.open(10)
      const answer = holdAround()

      const jumping = $chat.openAt(10, 2)
      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(4),
      })
      await flush()
      answer.resolve({ messages: range(1, 3), pins: [] })
      await jumping

      expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3, 4])
      expect($chat.hasNewer.value).toBe(false)
    })

    it('keeps the open conversation when the jump fails', async () => {
      server.pages['10 latest'] = range(1, 3)
      const $chat = await setup()
      await $chat.open(10)

      // no answer for 'around=2': the call fails
      await $chat.openAt(11, 2)

      expect($chat.openId.value).toBe(10)
      expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3])
    })

    it('fetches what came meanwhile when the jump fails', async () => {
      server.pages['10 after=3'] = [message(4)]
      const $chat = await setup()
      await $chat.open(10)
      const answer = holdAround()

      const jumping = $chat.openAt(10, 99)
      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(4),
      })
      await flush()
      answer.resolve(null)
      await jumping

      expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3, 4])
    })

    it('drops the pin of a message that the server no longer has', async () => {
      server.pins = [pinOf(2), pinOf(4)]
      const $chat = await setup()
      await $chat.open(10)
      const answered = vi.mocked(useApiCall).getMockImplementation()
      vi.mocked(useApiCall).mockImplementation(
        (url, options, messagePath, onError) => {
          if (options.query?.around !== undefined) {
            onError?.('notFound')
            return Promise.resolve(null)
          }
          return (
            answered?.(url, options, messagePath, onError) ??
            Promise.resolve(null)
          )
        },
      )

      await $chat.openAt(10, 99)
      expect($chat.pins.value.map(({ messageId }) => messageId)).toEqual([2, 4])
      await $chat.openAt(10, 4)

      expect($chat.pins.value.map(({ messageId }) => messageId)).toEqual([2])
    })
  })

  describe('in a window of a jump', () => {
    const openWindow = async () => {
      // 25 messages from 100 on fill the newer half of the page, so there may be more
      server.pages['10 around=100'] = range(75, 124)
      const $chat = await setup()
      await $chat.openAt(10, 100)
      return $chat
    }
    const afterCalls = () =>
      callsTo('/general/chat/10/messages', 'get').filter(
        ([, options]) => options.query?.after !== undefined,
      )

    it('requests one around page and no after page', async () => {
      const $chat = await openWindow()

      expect(afterCalls()).toHaveLength(0)
      expect($chat.hasNewer.value).toBe(true)
      expect($chat.messages.value).toHaveLength(50)
    })

    it('loads the next page once the reader scrolls to the bottom', async () => {
      server.pages['10 after=124'] = range(125, 130)
      const $chat = await openWindow()

      await $chat.loadNewer()

      expect(afterCalls()).toHaveLength(1)
      expect($chat.messages.value.at(-1)?.id).toBe(130)
      expect($chat.hasNewer.value).toBe(false)
    })

    it('does not append a live message while it ends before the newest', async () => {
      const $chat = await openWindow()

      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(999),
      })
      await flush()

      expect($chat.messages.value.some(({ id }) => id === 999)).toBe(false)
      expect($chat.messages.value).toHaveLength(50)
    })

    it('asks again after a failed page, and fetches the end when a message was dropped meanwhile', async () => {
      const $chat = await openWindow()

      // no answer for 'after=124': the call fails and the window stays open
      await $chat.loadNewer()
      expect($chat.hasNewer.value).toBe(true)

      server.pages['10 after=124'] = range(125, 126)
      server.pages['10 after=126'] = [message(127)]
      const loading = $chat.loadNewer()
      publishChatEvent({
        kind: 'message.created',
        conversationId: 10,
        message: message(127),
      })
      await loading

      expect($chat.hasNewer.value).toBe(false)
      expect($chat.messages.value.at(-1)?.id).toBe(127)
    })

    it('reloads the newest page when the viewer sends', async () => {
      const $chat = await openWindow()

      const isSent = await $chat.send('hi')

      expect(isSent).toBe(true)
      expect($chat.messages.value.map(({ id }) => id)).toEqual([1, 2, 3])
      expect($chat.hasNewer.value).toBe(false)
    })
  })
})
