import { computed, onScopeDispose, watch, type Ref } from 'vue'
import {
  CHAT_UNREAD_CAP,
  ChatConversationKind,
  type ChatConversation,
  type ChatConversationsPayload,
  type ChatMessage,
  type ChatUser,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import useApiCall from '~/composables/utils/useApiCall'
import useChatPing from '~/composables/utils/useChatPing'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

// The kind decides whether a message pings without a mention.
type UnreadEntry = Pick<
  ChatConversation,
  'unreadCount' | 'lastMessageId' | 'kind'
>

export interface ChatUnreadState {
  // The unread messages of each conversation the viewer is in, keyed by its id.
  byConversation: Partial<Record<number, UnreadEntry>>
  // The authors the server leaves out of the count, so that a created message of theirs is left out here too.
  blockedIds: readonly number[]
  // The open chat pages, which keep the count themselves while they are open, since only they know what is on screen.
  pages: number
  // Grows each time a chat page opens or closes, so the badge drops an answer it asked for before the page changed
  // the count.
  generation: number
  // Grows when something else changed what the server counts (an unblock), so the badge loads the count again.
  refreshRequests: number
}

// The unread messages behind the badge of the chat entry, shared by the menu and the chat page.
export const useChatUnreadState = () =>
  useState<ChatUnreadState>('chatUnread', () => ({
    byConversation: {},
    blockedIds: [],
    pages: 0,
    generation: 0,
    refreshRequests: 0,
  }))

export const toUnreadEntries = (
  conversations: readonly ChatConversation[],
): ChatUnreadState['byConversation'] => {
  const entries: ChatUnreadState['byConversation'] = {}
  conversations.forEach(({ id, unreadCount, lastMessageId, kind }) => {
    entries[id] = { unreadCount, lastMessageId, kind }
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
    return { ...entry, unreadCount: 0, lastMessageId: message.id }
  }
  if (options.blockedIds.includes(message.authorId)) {
    return { ...entry, lastMessageId: message.id }
  }
  return {
    ...entry,
    unreadCount: Math.min(entry.unreadCount + 1, CHAT_UNREAD_CAP + 1),
    lastMessageId: message.id,
  }
}

const logFailure = (error: unknown) => {
  console.error(error)
}

// The wait before a failed load is tried again doubles up to the last one, so a server that is down gets a few
// requests per viewer and minute rather than one per message.
const RETRY_FIRST_MS = 2000
const RETRY_LAST_MS = 60_000

type RefreshResult = 'applied' | 'dropped' | 'failed'

// The number of unread chat messages, for the badge of the chat entry. It loads once and after a reconnect or a
// changed conversation, and counts the created messages itself, so a busy chat room costs the server no request per
// message and viewer. Only a user who may open the chat asks, since the route answers nobody else.
export default function useChatUnread(): { count: Readonly<Ref<number>> } {
  const $permissions = usePermissions()
  const { user } = useUser()
  const state = useChatUnreadState()
  const { loadPreferences, notify } = useChatPing()

  const count = computed(() =>
    Object.values(state.value.byConversation).reduce(
      (sum, entry) => sum + (entry?.unreadCount ?? 0),
      0,
    ),
  )

  // Nor while the viewer has to change the password: the backend refuses everything but that change until then, and
  // the toast of that refusal would cover the one of the login.
  const isAllowed = () =>
    !user.value.mustChangePassword &&
    $permissions.checkPermissionByRouteName('chatList')

  // One load runs at a time and at most one more waits behind it, however many events ask for one meanwhile.
  const queue = { isRunning: false, isPending: false, withBlocks: false }
  // Read through functions, since a load in between changes them and the type checker would keep the narrowing.
  const hasPending = () => queue.isPending
  const isAskedWithBlocks = () => queue.withBlocks
  // The created messages that arrived while a load was on its way. Its answer may have been read before them, so
  // they are counted again on top of it unless the answer's newest message already includes them.
  const arrivedDuringLoad: ChatMessage[] = []
  const retry: {
    timer: ReturnType<typeof setTimeout> | null
    delay: number
    hasFailed: boolean
  } = { timer: null, delay: RETRY_FIRST_MS, hasFailed: false }
  const lifecycle = { hasLoaded: false, isDisposed: false }

  const loadBlocks = async () => {
    if (!$permissions.checkPermissionByRouteName('chatBlocks')) {
      state.value.blockedIds = []
      return
    }
    const blocks = await useApiCall<ChatUser[]>('/profile/chat-blocks', {})
    if (blocks) {
      state.value.blockedIds = blocks.map(({ id }) => id)
    }
  }

  const countInto = (
    entries: ChatUnreadState['byConversation'],
    message: ChatMessage,
  ): boolean => {
    const entry = entries[message.conversationId]
    if (entry === undefined) {
      return false
    }
    if (entry.lastMessageId === null || message.id > entry.lastMessageId) {
      entries[message.conversationId] = countCreatedMessage(entry, message, {
        viewerId: user.value.userId,
        blockedIds: state.value.blockedIds,
      })
    }
    return true
  }

  const refresh = async (withBlocks: boolean): Promise<RefreshResult> => {
    if (!isAllowed()) {
      state.value.byConversation = {}
      return 'dropped'
    }
    if (withBlocks) {
      // The preferences change as rarely as the blocks, and the profile's form writes them itself.
      await Promise.all([loadBlocks(), loadPreferences()])
    }
    // Every message before this point is part of the answer, so only the later ones are kept for it.
    arrivedDuringLoad.length = 0
    const { generation } = state.value
    // A retry shows no toast again: the first failure told the viewer, and the badge keeps the last count.
    const payload = await useApiCall<ChatConversationsPayload>(
      '/general/chat',
      {},
      undefined,
      () => retry.hasFailed,
    )
    if (payload === null) {
      return 'failed'
    }
    // An open chat page has loaded the list itself, and one that opened or closed meanwhile wrote a newer count.
    if (state.value.pages > 0 || state.value.generation !== generation) {
      lifecycle.hasLoaded = true
      return 'dropped'
    }
    const entries = toUnreadEntries(payload.conversations)
    const lacksConversation = arrivedDuringLoad
      .map((message) => countInto(entries, message))
      .includes(false)
    arrivedDuringLoad.length = 0
    state.value.byConversation = entries
    lifecycle.hasLoaded = true
    if (lacksConversation) {
      // The answer was read before the conversation of a message that arrived meanwhile existed.
      queue.isPending = true
    }
    return 'applied'
  }

  const scheduleRetry = (withBlocks: boolean) => {
    if (lifecycle.isDisposed) {
      return
    }
    retry.hasFailed = true
    retry.timer = setTimeout(() => {
      retry.timer = null
      request(withBlocks)
    }, retry.delay)
    retry.delay = Math.min(retry.delay * 2, RETRY_LAST_MS)
  }

  const drain = async () => {
    queue.isRunning = true
    try {
      while (hasPending()) {
        const { withBlocks } = queue
        queue.isPending = false
        queue.withBlocks = false
        let result: RefreshResult = 'failed'
        try {
          result = await refresh(withBlocks)
        } catch (error) {
          logFailure(error)
        }
        if (result === 'failed') {
          // The retry stands in for whatever was asked meanwhile.
          scheduleRetry(withBlocks || isAskedWithBlocks())
          queue.isPending = false
          queue.withBlocks = false
          return
        }
        retry.delay = RETRY_FIRST_MS
        retry.hasFailed = false
      }
    } finally {
      queue.isRunning = false
    }
  }

  function request(withBlocks: boolean) {
    if (lifecycle.isDisposed) {
      return
    }
    if (retry.timer !== null) {
      clearTimeout(retry.timer)
      retry.timer = null
    }
    queue.isPending = true
    queue.withBlocks = queue.withBlocks || withBlocks
    if (!queue.isRunning) {
      drain().catch(logFailure)
    }
  }

  const handleCreated = (message: ChatMessage) => {
    if (queue.isRunning) {
      arrivedDuringLoad.push(message)
    }
    const known = state.value.byConversation[message.conversationId]
    // Away from the chat page the badge plays the blip. A conversation it doesn't know yet is a new chat group or
    // direct message, as every room is listed; before the first answer it can't tell a new one from a known one.
    if (known !== undefined || lifecycle.hasLoaded) {
      notify(message, {
        isRoom: known?.kind === ChatConversationKind.ROOM,
        isBlocked: state.value.blockedIds.includes(message.authorId),
        isWatched: false,
      })
    }
    const entries = { ...state.value.byConversation }
    if (countInto(entries, message)) {
      state.value.byConversation = entries
      return
    }
    // A conversation the badge doesn't know yet, e.g. the first direct message of a partner. A load on its way picks
    // it up afterwards, and before a first answer or while a failed load waits for its retry, that load counts it.
    if (!queue.isRunning && retry.timer === null && lifecycle.hasLoaded) {
      request(false)
    }
  }

  const handleRead = (conversationId: number, messageId: number) => {
    // A load on its way may have read the count before the marker moved, and its answer would bring the read messages
    // back, so one more load follows it.
    if (queue.isRunning) {
      request(false)
      return
    }
    const entry = state.value.byConversation[conversationId]
    if (entry?.lastMessageId === undefined || entry.lastMessageId === null) {
      return
    }
    // Read up to a message before the newest leaves some unread, which only the server can count.
    if (entry.lastMessageId > messageId) {
      request(false)
      return
    }
    state.value.byConversation = {
      ...state.value.byConversation,
      [conversationId]: { ...entry, unreadCount: 0 },
    }
  }

  // The badge doesn't know which messages it counted, so a deleted one is counted by the server again, and only where
  // something is unread at all.
  const handleDeleted = (conversationId: number) => {
    const entry = state.value.byConversation[conversationId]
    if (entry !== undefined && entry.unreadCount > 0) {
      request(false)
    }
  }

  const handleEvent = (event: ChatEvent) => {
    // An open chat page counts what it shows itself, and the shared state follows it.
    if (state.value.pages > 0) {
      return
    }
    if (event.kind === 'message.created') {
      handleCreated(event.message)
    } else if (event.kind === 'message.deleted') {
      handleDeleted(event.conversationId)
    } else if (
      event.kind === 'conversation.changed' ||
      event.kind === 'party.archived'
    ) {
      request(false)
    } else if (event.kind === 'conversation.read') {
      handleRead(event.conversationId, event.messageId)
    }
  }

  // The first load runs in the browser only, as the server would throw the answer away.
  if (!import.meta.server) {
    const { $liveUpdates } = useNuxtApp()
    request(true)
    watch(isAllowed, () => {
      request(true)
    })
    watch(
      () => state.value.refreshRequests,
      () => {
        if (state.value.pages === 0) {
          request(true)
        }
      },
    )
    const unsubscribes = [
      $liveUpdates.onChat(handleEvent),
      // The events of the gap are lost, so the count loads again.
      $liveUpdates.onReconnect(() => {
        if (state.value.pages === 0) {
          request(true)
        }
      }),
    ]
    onScopeDispose(() => {
      lifecycle.isDisposed = true
      if (retry.timer !== null) {
        clearTimeout(retry.timer)
      }
      unsubscribes.forEach((unsubscribe) => {
        unsubscribe()
      })
    })
  }

  return { count }
}
