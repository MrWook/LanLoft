// @vitest-environment jsdom
import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  ChatConversationKind,
  ChatOwnerFeature,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useUser from '~/composables/useUser'
import useChat from '~/composables/pages/general/useChat'
import usePresence from '~/composables/usePresence'
import ChatPage from './chat.vue'

vi.mock('~/composables/pages/general/useChat')
vi.mock('~/composables/usePresence')

const room: ChatConversation = {
  id: 7,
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
}

const openDirect = vi.fn<(userId: number) => Promise<void>>()
const open = vi.fn<(id: number) => Promise<void>>()
const openId = ref<number | null>(null)

beforeEach(() => {
  vi.mocked(usePresence).mockReturnValue({
    presenceOf: () => undefined,
    onlineIds: computed(() => new Set<number>()),
  })
  open.mockReset().mockImplementation((id) => {
    openId.value = id
    return Promise.resolve()
  })
  openId.value = null
  openDirect.mockReset().mockImplementation(() => {
    openId.value = 9
    return Promise.resolve()
  })
  vi.mocked(useChat).mockReturnValue({
    conversations: ref([room]),
    openId,
    messages: ref([]),
    pins: ref([]),
    hasOlder: ref(false),
    hasNewer: ref(false),
    onlineIds: computed(() => new Set<number>()),
    users: ref([{ id: 3, nickname: 'Bob' }]),
    viewer: ref(null),
    blockedIds: computed(() => new Set<number>()),
    totalUnread: computed(() => 0),
    ready: Promise.resolve(),
    open,
    openAt: vi.fn(),
    loadOlder: vi.fn(),
    loadNewer: vi.fn(),
    jumpTo: vi.fn(),
    setAtBottom: vi.fn(),
    send: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn(),
    toggleReaction: vi.fn(),
    pin: vi.fn(),
    unpin: vi.fn(),
    canPin: vi.fn(() => false),
    openDirect,
    createGroup: vi.fn(),
    editGroup: vi.fn(),
    leave: vi.fn(),
    block: vi.fn(),
  })
  vi.mocked(navigateTo).mockClear()
  useUser().user.value.userId = 1
  grantPermissions('chatList', 'chatWrite')
})

const pinned = {
  messageId: 4,
  body: 'pinned text',
  authorId: 3,
  authorName: 'Bob',
  pinnedAt: '2026-12-25T10:00:00.000Z',
  pinnedByName: 'orga',
}

describe('chat page', () => {
  it('opens the conversation of ?c', async () => {
    useRoute().query.c = '7'

    await renderAsyncComponent(ChatPage)

    expect(open).toHaveBeenCalledWith(7)
    expect(screen.getByTestId('chat-composer')).toBeVisible()
  })

  it('shows the sidebar without ?c', async () => {
    await renderAsyncComponent(ChatPage)

    expect(open).not.toHaveBeenCalled()
    expect(screen.getByTestId('chat-conversation-7')).toBeVisible()
  })

  it('hides the composer without the permission to write', async () => {
    grantPermissions('chatList')
    useRoute().query.c = '7'

    await renderAsyncComponent(ChatPage)

    expect(screen.queryByTestId('chat-composer')).not.toBeInTheDocument()
    expect(screen.getByText('pages.chat.readOnly')).toBeVisible()
  })

  it('replaces the composer with the read-only line for a non-moderator', async () => {
    vi.mocked(useChat).mockReturnValue({
      ...vi.mocked(useChat)(),
      conversations: ref([{ ...room, isReadOnly: true }]),
    })
    useRoute().query.c = '7'

    await renderAsyncComponent(ChatPage)

    expect(screen.queryByTestId('chat-composer')).not.toBeInTheDocument()
    expect(screen.getByText('pages.chat.roomReadOnly')).toBeVisible()
  })

  it('keeps the composer for a moderator', async () => {
    grantPermissions('chatList', 'chatWrite', 'chatModerate')
    vi.mocked(useChat).mockReturnValue({
      ...vi.mocked(useChat)(),
      conversations: ref([{ ...room, isReadOnly: true }]),
    })
    useRoute().query.c = '7'

    await renderAsyncComponent(ChatPage)

    expect(screen.getByTestId('chat-composer')).toBeVisible()
    expect(screen.queryByText('pages.chat.roomReadOnly')).toBeNull()
  })

  it('follows a new direct message with ?c', async () => {
    await renderAsyncComponent(ChatPage)

    await userEvent.click(screen.getByTestId('chat-add-direct'))
    await userEvent.click(await screen.findByTestId('chat-new-user-3'))

    expect(openDirect).toHaveBeenCalledWith(3)
    expect(navigateTo).toHaveBeenCalledWith({ query: { c: '9' } })
  })

  it.each([
    ['the owner', 1, true],
    ['another member', 4, false],
  ])(
    'shows the edit button of a group to %s: %s',
    async (_who, ownerId, isShown) => {
      const group: ChatConversation = {
        ...room,
        id: 8,
        kind: ChatConversationKind.GROUP,
        name: 'Crew',
        ownerId,
      }
      vi.mocked(useChat).mockReturnValue({
        ...vi.mocked(useChat)(),
        conversations: ref([group]),
      })
      useRoute().query.c = '8'

      await renderAsyncComponent(ChatPage)

      expect(screen.queryByTestId('chat-edit-group') !== null).toBe(isShown)
      expect(screen.getByTestId('chat-leave-group')).toBeVisible()
    },
  )

  it('hides the edit action of a feature group but keeps leaving', async () => {
    const group: ChatConversation = {
      ...room,
      id: 8,
      kind: ChatConversationKind.GROUP,
      name: 'Red · Cup',
      ownerId: 1,
      isFeatureOwned: true,
      ownerFeature: ChatOwnerFeature.TOURNAMENT_TEAM,
    }
    vi.mocked(useChat).mockReturnValue({
      ...vi.mocked(useChat)(),
      conversations: ref([group]),
    })
    useRoute().query.c = '8'

    await renderAsyncComponent(ChatPage)

    expect(screen.queryByTestId('chat-edit-group')).not.toBeInTheDocument()
    expect(screen.getByTestId('chat-leave-group')).toBeVisible()
  })

  it('shows no subtitle above a chat room', async () => {
    useRoute().query.c = '7'

    await renderAsyncComponent(ChatPage)

    expect(screen.queryByTestId('chat-conversation-subtitle')).toBeNull()
  })

  it('counts the members of a chat group below its name', async () => {
    vi.mocked(useChat).mockReturnValue({
      ...vi.mocked(useChat)(),
      conversations: ref([
        {
          ...room,
          id: 8,
          kind: ChatConversationKind.GROUP,
          name: 'Crew',
          ownerId: 1,
          memberIds: [1, 3, 4],
        },
      ]),
    })
    useRoute().query.c = '8'

    await renderAsyncComponent(ChatPage)

    expect(screen.getByTestId('chat-conversation-subtitle')).toHaveTextContent(
      'pages.chat.memberCount',
    )
  })

  it.each([
    ['online', new Set([3]), 'pages.chat.online'],
    ['away', new Set<number>(), null],
  ])(
    'says below a direct message whether the partner is %s',
    async (_state, onlineIds, subtitle) => {
      vi.mocked(useChat).mockReturnValue({
        ...vi.mocked(useChat)(),
        conversations: ref([
          {
            ...room,
            id: 9,
            kind: ChatConversationKind.DIRECT,
            name: null,
            partnerId: 3,
            memberIds: [1, 3],
          },
        ]),
        onlineIds: computed(() => onlineIds),
      })
      useRoute().query.c = '9'

      await renderAsyncComponent(ChatPage)

      expect(
        screen
          .queryByTestId('chat-conversation-subtitle')
          ?.textContent.trim() ?? null,
      ).toBe(subtitle)
    },
  )

  describe('the unpin button of the pin bar', () => {
    const direct: ChatConversation = {
      ...room,
      id: 9,
      kind: ChatConversationKind.DIRECT,
      name: null,
      partnerId: 3,
    }
    const prepare = (
      conversation: ChatConversation,
      blocked: number[] = [],
    ) => {
      vi.mocked(useChat).mockReturnValue({
        ...vi.mocked(useChat)(),
        conversations: ref([conversation]),
        pins: ref([pinned]),
        blockedIds: ref(new Set(blocked)),
        canPin: vi.fn(() => true),
      })
      useRoute().query.c = String(conversation.id)
    }

    it('shows for a viewer who may write and pin', async () => {
      prepare(room)

      await renderAsyncComponent(ChatPage)

      expect(screen.getByTestId('chat-pin-unpin')).toBeVisible()
    })

    it('hides without the permission to write', async () => {
      grantPermissions('chatList')
      prepare(room)

      await renderAsyncComponent(ChatPage)

      expect(screen.queryByTestId('chat-pin-unpin')).not.toBeInTheDocument()
    })

    it('hides in a direct message with a blocked partner', async () => {
      prepare(direct, [3])

      await renderAsyncComponent(ChatPage)

      expect(screen.queryByTestId('chat-pin-unpin')).not.toBeInTheDocument()
    })

    it('shows in a direct message without a block', async () => {
      prepare(direct)

      await renderAsyncComponent(ChatPage)

      expect(screen.getByTestId('chat-pin-unpin')).toBeVisible()
    })
  })
})
