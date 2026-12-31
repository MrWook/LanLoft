import { computed, onScopeDispose, watch, type Ref } from 'vue'
import {
  CHAT_UNREAD_CAP,
  type ChatConversation,
  type ChatConversationsPayload,
  type ChatMessage,
  type ChatUser,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

type UnreadEntry = Pick<ChatConversation, 'unreadCount' | 'lastMessageId'>

export interface ChatUnreadState {
  // The unread messages of each conversation the viewer is in, keyed by its id.
  byConversation: Partial<Record<number, UnreadEntry>>
  // The authors the server leaves out of the count, so that a created message of theirs is left out here too.
  blockedIds: readonly number[]
  // The open chat pages, which keep the count themselves while they are open, since only they know what is on screen.
  pages: number
}

// The unread messages behind the badge of the chat entry, shared by the menu and the chat page.
export const useChatUnreadState = () =>
  useState<ChatUnreadState>('chatUnread', () => ({
    byConversation: {},
    blockedIds: [],
    pages: 0,
  }))

export const toUnreadEntries = (
  conversations: readonly ChatConversation[],
): ChatUnreadState['byConversation'] => {
  const entries: ChatUnreadState['byConversation'] = {}
  conversations.forEach(({ id, unreadCount, lastMessageId }) => {
    entries[id] = { unreadCount, lastMessageId }
  })
  return entries
}

// Counts a created message like the server does: an own message moves the author's read marker onto it, a blocked
// author's message and one past the cap count nothing.
export const countCreatedMessage = (
  entry: UnreadEntry,
  message: ChatMessage,
  options: { viewerId: number | null; blockedIds: readonly number[] },
): UnreadEntry => {
  if (message.authorId === options.viewerId) {
    return { unreadCount: 0, lastMessageId: message.id }
  }
  if (options.blockedIds.includes(message.authorId)) {
    return { ...entry, lastMessageId: message.id }
  }
  return {
    unreadCount: Math.min(entry.unreadCount + 1, CHAT_UNREAD_CAP + 1),
    lastMessageId: message.id,
  }
}

const logFailure = (error: unknown) => {
  console.error(error)
}

// The number of unread chat messages, for the badge of the chat entry. It loads once and after a reconnect or a
// changed conversation, and counts the created messages itself, so a busy chat room costs the server no request per
// message and viewer. Only a user who may open the chat asks, since the route answers nobody else.
export default function useChatUnread(): { count: Readonly<Ref<number>> } {
  const $permissions = usePermissions()
  const { user } = useUser()
  const state = useChatUnreadState()

  const count = computed(() =>
    Object.values(state.value.byConversation).reduce(
      (sum, entry) => sum + (entry?.unreadCount ?? 0),
      0,
    ),
  )

  const isAllowed = () => $permissions.checkPermissionByRouteName('chatList')

  const newestList = useNewestRequest()
  const newestBlocks = useNewestRequest()

  const loadBlocks = async () => {
    if (!$permissions.checkPermissionByRouteName('chatBlocks')) {
      state.value.blockedIds = []
      return
    }
    const blocks = await newestBlocks(() =>
      useApiCall<ChatUser[]>('/profile/chat-blocks', {}),
    )
    if (blocks) {
      state.value.blockedIds = blocks.map(({ id }) => id)
    }
  }

  const refresh = async (withBlocks: boolean) => {
    if (!isAllowed()) {
      state.value.byConversation = {}
      return
    }
    if (withBlocks) {
      await loadBlocks()
    }
    const payload = await newestList(() =>
      useApiCall<ChatConversationsPayload>('/general/chat', {}),
    )
    // A failed request keeps the last count instead of claiming that nothing is unread, and an open chat page has
    // loaded the list itself.
    if (payload && state.value.pages === 0) {
      state.value.byConversation = toUnreadEntries(payload.conversations)
    }
  }

  const run = (withBlocks: boolean) => {
    refresh(withBlocks).catch(logFailure)
  }

  const handleCreated = (message: ChatMessage) => {
    const entry = state.value.byConversation[message.conversationId]
    if (entry === undefined) {
      // A conversation the badge doesn't know yet, e.g. the first direct message of a partner
      run(false)
      return
    }
    state.value.byConversation = {
      ...state.value.byConversation,
      [message.conversationId]: countCreatedMessage(entry, message, {
        viewerId: user.value.userId,
        blockedIds: state.value.blockedIds,
      }),
    }
  }

  const handleRead = (conversationId: number, messageId: number) => {
    const entry = state.value.byConversation[conversationId]
    if (entry?.lastMessageId === undefined || entry.lastMessageId === null) {
      return
    }
    // Read up to a message before the newest leaves some unread, which only the server can count.
    if (entry.lastMessageId > messageId) {
      run(false)
      return
    }
    state.value.byConversation = {
      ...state.value.byConversation,
      [conversationId]: { ...entry, unreadCount: 0 },
    }
  }

  const handleEvent = (event: ChatEvent) => {
    // An open chat page counts what it shows itself, and the shared state follows it.
    if (state.value.pages > 0) {
      return
    }
    if (event.kind === 'message.created') {
      handleCreated(event.message)
    } else if (event.kind === 'conversation.changed') {
      run(false)
    } else if (event.kind === 'conversation.read') {
      handleRead(event.conversationId, event.messageId)
    }
  }

  // The first load runs in the browser only, as the server would throw the answer away.
  if (!import.meta.server) {
    const { $liveUpdates } = useNuxtApp()
    run(true)
    watch(isAllowed, () => {
      run(true)
    })
    const unsubscribes = [
      $liveUpdates.onChat(handleEvent),
      // The events of the gap are lost, so the count loads again.
      $liveUpdates.onReconnect(() => {
        if (state.value.pages === 0) {
          run(true)
        }
      }),
    ]
    onScopeDispose(() => {
      unsubscribes.forEach((unsubscribe) => {
        unsubscribe()
      })
    })
  }

  return { count }
}
