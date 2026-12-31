// @vitest-environment jsdom
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import {
  ChatConversationKind,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useChat from '~/composables/pages/general/useChat'
import ChatPage from './chat.vue'

vi.mock('~/composables/pages/general/useChat')

const room: ChatConversation = {
  id: 7,
  kind: ChatConversationKind.ROOM,
  name: 'General',
  partnerId: null,
  ownerId: null,
  isFeatureOwned: false,
  memberIds: [],
  unreadCount: 0,
  mentionCount: 0,
  lastMessageId: null,
  lastReadMessageId: null,
}

const open = vi.fn<(id: number) => Promise<void>>()
const openId = ref<number | null>(null)

beforeEach(() => {
  open.mockReset().mockImplementation((id) => {
    openId.value = id
    return Promise.resolve()
  })
  openId.value = null
  vi.mocked(useChat).mockReturnValue({
    conversations: ref([room]),
    openId,
    messages: ref([]),
    hasOlder: ref(false),
    onlineIds: ref(new Set<number>()),
    users: ref([]),
    blockedIds: ref(new Set<number>()),
    totalUnread: computed(() => 0),
    ready: Promise.resolve(),
    open,
    loadOlder: vi.fn(),
    jumpTo: vi.fn(),
    setAtBottom: vi.fn(),
    send: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn(),
    toggleReaction: vi.fn(),
    openDirect: vi.fn(),
    createGroup: vi.fn(),
    editGroup: vi.fn(),
    leave: vi.fn(),
    block: vi.fn(),
  })
  grantPermissions('chatList', 'chatWrite')
})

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
})
