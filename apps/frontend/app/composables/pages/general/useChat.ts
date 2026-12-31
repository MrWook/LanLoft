import { onScopeDispose } from 'vue'
import {
  CHAT_PAGE_LIMIT,
  CHAT_UNREAD_CAP,
  ChatConversationKind,
  type ChatConversation,
  type ChatConversationsPayload,
  type ChatMessage,
  type ChatMessagesPayload,
  type ChatMessagesQuery,
  type ChatPin,
  type ChatPresencePayload,
  type ChatUser,
  type ChatUsersPayload,
  type SendChatMessageBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import useApiCall from '~/composables/utils/useApiCall'
import {
  countCreatedMessage,
  toUnreadEntries,
  useChatUnreadState,
} from '~/composables/useChatUnread'
import useChatPing from '~/composables/utils/useChatPing'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

const apiBasePath = '/general/chat'
// No text for the success, so that sending and reacting all evening shows no toast
const messagePath = 'pages.chat.messages'

// Puts the incoming messages among the known ones: a page of a catch-up and an event of the socket can arrive in any
// order, and an id is never shown twice.
const mergeMessages = (
  known: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] => {
  const byId = new Map(known.map((message) => [message.id, message]))
  incoming.forEach((message) => {
    byId.set(message.id, message)
  })
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

const replaceMessage = (
  known: readonly ChatMessage[],
  message: ChatMessage,
): ChatMessage[] => {
  return known.map((entry) => (entry.id === message.id ? message : entry))
}

const withoutPin = (known: readonly ChatPin[], messageId: number): ChatPin[] =>
  known.filter((pin) => pin.messageId !== messageId)

const logFailure = (error: unknown) => {
  console.error(error)
}

// The state of the chat page: the sidebar, the open conversation with its messages, who is online and the blocked
// users, kept up to date by the chat events of the live-updates socket.
export default function useChat() {
  const { user } = useUser()
  const { checkPermissionByRouteName } = usePermissions()
  const { loadPreferences, notify } = useChatPing()

  const conversations = ref<ChatConversation[]>([])
  const openId = ref<number | null>(null)
  const messages = ref<ChatMessage[]>([])
  const pins = ref<ChatPin[]>([])
  const hasOlder = ref(false)
  // true while the loaded messages end before the newest one of the conversation, as after a jump to an old message
  const hasNewer = ref(false)
  const onlineIds = ref<ReadonlySet<number>>(new Set())
  const users = ref<ChatUser[]>([])
  const viewer = ref<ChatUser | null>(null)
  const blockedIds = ref<ReadonlySet<number>>(new Set())

  const totalUnread = computed(() =>
    conversations.value.reduce((sum, { unreadCount }) => sum + unreadCount, 0),
  )

  // The badge of the menu follows what the page shows, so reading a conversation lowers it at once, and the blocks the
  // page learns keep the badge's count like the server's once the page is closed.
  const sharedUnread = useChatUnreadState()
  watch(conversations, (list) => {
    sharedUnread.value.byConversation = toUnreadEntries(list)
  })
  watch(blockedIds, (ids) => {
    sharedUnread.value.blockedIds = [...ids]
  })

  const newestSidebar = useNewestRequest()
  const loadConversations = async () => {
    const payload = await newestSidebar(() =>
      useApiCall<ChatConversationsPayload>(apiBasePath, {}),
    )
    if (!payload) {
      return
    }
    conversations.value = payload.conversations
    // a conversation the viewer left or lost access to can't stay open
    const open = openId.value
    if (open !== null && !payload.conversations.some(({ id }) => id === open)) {
      openId.value = null
      messages.value = []
      pins.value = []
      hasOlder.value = false
      hasNewer.value = false
    }
  }

  const loadPresence = async () => {
    const payload = await useApiCall<ChatPresencePayload>(
      `${apiBasePath}/presence`,
      {},
    )
    if (payload) {
      // Until the dot shows the four states, every state but offline counts as online
      onlineIds.value = new Set(
        payload.presences
          .filter((presence) => presence.state !== 'offline')
          .map((presence) => presence.userId),
      )
    }
  }

  const loadUsers = async () => {
    const payload = await useApiCall<ChatUsersPayload>(
      `${apiBasePath}/users`,
      {},
    )
    if (payload) {
      users.value = payload.users
      viewer.value = payload.viewer
    }
  }

  const loadBlocks = async () => {
    if (!checkPermissionByRouteName('chatBlocks')) {
      return
    }
    const blocks = await useApiCall<ChatUser[]>('/profile/chat-blocks', {})
    if (blocks) {
      blockedIds.value = new Set(blocks.map(({ id }) => id))
    }
  }

  // The pins come with every page, so the newest page of a catch-up or an opening refreshes them too.
  const fetchPage = async (
    id: number,
    query: ChatMessagesQuery,
    onError?: (code: unknown) => boolean,
  ) => {
    return await useApiCall<ChatMessagesPayload>(
      `${apiBasePath}/${id}/messages`,
      { query },
      undefined,
      onError,
    )
  }

  const fetchMessages = async (id: number, query: ChatMessagesQuery) => {
    const payload = await fetchPage(id, query)
    return payload?.messages ?? null
  }

  // the viewer can only mark read what is on screen: the bottom of an open conversation in a visible tab
  const readState = { isAtBottom: false }
  const markedIds = new Map<number, number>()

  const markRead = async () => {
    const id = openId.value
    const newest = messages.value.at(-1)
    if (
      id === null ||
      newest === undefined ||
      !readState.isAtBottom ||
      hasNewer.value ||
      document.visibilityState !== 'visible' ||
      (markedIds.get(id) ?? 0) >= newest.id
    ) {
      return
    }
    markedIds.set(id, newest.id)
    conversations.value = conversations.value.map((conversation) =>
      conversation.id === id
        ? {
            ...conversation,
            unreadCount: 0,
            mentionCount: 0,
            lastReadMessageId: newest.id,
          }
        : conversation,
    )
    const response = await useApiCall(
      `${apiBasePath}/${id}/read`,
      { method: 'post', body: { messageId: newest.id } },
      messagePath,
    )
    // The server kept the messages unread, so the sidebar and the badge show its count again.
    if (!response) {
      markedIds.delete(id)
      await loadConversations()
    }
  }

  const setAtBottom = async (isAtBottom: boolean) => {
    readState.isAtBottom = isAtBottom
    await markRead()
  }

  // The jump that is on its way: while its page loads, the events of the conversation must not be appended (the page
  // replaces the messages, so an appended one would sit behind a gap), and a newer jump or an open makes it stale.
  const jump = { ticket: 0, isPending: false }

  const open = async (id: number) => {
    jump.ticket += 1
    jump.isPending = false
    openId.value = id
    // the page scrolls to the bottom of the new conversation and says so with setAtBottom
    readState.isAtBottom = false
    messages.value = []
    pins.value = []
    hasOlder.value = false
    hasNewer.value = false
    const payload = await fetchPage(id, {})
    // another conversation was opened while this one loaded
    if (openId.value !== id || !payload) {
      return
    }
    // what the events delivered while the page loaded is newer than the page, so it wins
    messages.value = mergeMessages(payload.messages, messages.value)
    pins.value = payload.pins
    hasOlder.value = payload.messages.length >= CHAT_PAGE_LIMIT
    await markRead()
  }

  // false when there was nothing to load or the request failed, so a jump doesn't loop on it
  const fetchOlder = async () => {
    const id = openId.value
    const oldest = messages.value.at(0)
    if (id === null || oldest === undefined || !hasOlder.value) {
      return false
    }
    const page = await fetchMessages(id, { before: oldest.id })
    if (openId.value !== id || !page) {
      return false
    }
    messages.value = mergeMessages(messages.value, page)
    hasOlder.value = page.length >= CHAT_PAGE_LIMIT
    return true
  }

  const loadOlder = async () => {
    await fetchOlder()
  }

  // The message may sit pages above, so the older pages load until it is there or the history ends.
  const jumpTo = async (messageId: number) => {
    while (!messages.value.some(({ id }) => id === messageId)) {
      const isLoaded = await fetchOlder()
      if (!isLoaded) {
        return
      }
    }
  }

  // The pages after the newest known message, up to the newest one of the conversation.
  const loadAllNewer = async (id: number) => {
    let cursor = messages.value.at(-1)?.id
    if (cursor === undefined) {
      return
    }
    for (;;) {
      const page = await fetchPage(id, { after: cursor })

      if (openId.value !== id || !page) {
        return
      }
      messages.value = mergeMessages(messages.value, page.messages)
      pins.value = page.pins
      const last = page.messages.at(-1)
      if (last === undefined || page.messages.length < CHAT_PAGE_LIMIT) {
        break
      }
      cursor = last.id
    }
    await markRead()
  }

  // set by an event that wasn't appended since the window ends before the newest message
  const droppedWhileLoading = { isDropped: false }

  // The next page after the newest loaded message, for the reader who scrolled to the bottom of a window.
  const loadNewer = async () => {
    const id = openId.value
    const newest = messages.value.at(-1)
    if (id === null || newest === undefined || !hasNewer.value) {
      return
    }
    droppedWhileLoading.isDropped = false
    const page = await fetchPage(id, { after: newest.id })
    // a failed page leaves hasNewer set, so the next scroll to the bottom asks again
    if (openId.value !== id || !page) {
      return
    }
    messages.value = mergeMessages(messages.value, page.messages)
    pins.value = page.pins
    hasNewer.value = page.messages.length >= CHAT_PAGE_LIMIT
    // A message created while the page loaded was dropped and may be newer than the page, so the end is fetched again.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- an event sets it while the page loads
    if (!hasNewer.value && droppedWhileLoading.isDropped) {
      droppedWhileLoading.isDropped = false
      await loadAllNewer(id)
      return
    }
    await markRead()
  }

  // Opens the conversation at a message (a pin or a search hit) with the page around it. The pages after it load when
  // the reader scrolls down (loadNewer), and the events of new messages wait until then, so they leave no gap.
  const openAt = async (conversationId: number, messageId: number) => {
    const isLoaded =
      openId.value === conversationId &&
      messages.value.some(({ id }) => id === messageId)
    if (isLoaded) {
      return
    }
    jump.ticket += 1
    const { ticket } = jump
    jump.isPending = true
    droppedWhileLoading.isDropped = false
    // The current conversation stays on screen until the page is there, so a failed jump changes nothing.
    const answer = { isGone: false }
    const payload = await fetchPage(
      conversationId,
      { around: messageId },
      (code) => {
        answer.isGone = code === 'notFound'
        return false
      },
    )
    if (ticket !== jump.ticket) {
      return
    }
    jump.isPending = false
    if (!payload) {
      // The message is gone (a pin that the server no longer has), so the bar must not offer it again.

      if (answer.isGone) {
        pins.value = withoutPin(pins.value, messageId)
      }
      // An event that arrived meanwhile was not appended, so the open conversation fetches what it missed.
      const id = openId.value
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- an event sets it while the page loads
      if (id !== null && !hasNewer.value && droppedWhileLoading.isDropped) {
        droppedWhileLoading.isDropped = false
        await loadAllNewer(id)
      }
      return
    }
    openId.value = conversationId
    readState.isAtBottom = false
    messages.value = payload.messages
    pins.value = payload.pins
    // The page holds half a page of older messages when there are that many, and the loading of older ones says the
    // rest.
    hasOlder.value = payload.messages.length > 0
    // The page ends with a full run of messages from the named one on, unless the conversation ends there.
    const fromMessage = payload.messages.filter(({ id }) => id >= messageId)
    hasNewer.value =
      fromMessage.length >= CHAT_PAGE_LIMIT - Math.floor(CHAT_PAGE_LIMIT / 2)
    // A message that was held back may be newer than the page, and no scroll would ask for it if the page ends the
    // conversation.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- an event sets it while the page loads
    if (!hasNewer.value && droppedWhileLoading.isDropped) {
      droppedWhileLoading.isDropped = false
      await loadAllNewer(conversationId)
    }
  }

  // The newest page in place of the window that a jump opened, so that an own message shows where it belongs.
  const reloadNewest = async (id: number) => {
    const payload = await fetchPage(id, {})
    if (openId.value !== id || !payload) {
      return false
    }
    messages.value = payload.messages
    pins.value = payload.pins
    hasOlder.value = payload.messages.length >= CHAT_PAGE_LIMIT
    hasNewer.value = false
    return true
  }

  // The events of the socket that were missed while it was down: the pages after the newest known message.
  const catchUp = async () => {
    const id = openId.value
    if (id === null) {
      return
    }
    if (messages.value.at(-1) === undefined) {
      await open(id)
      return
    }
    // a window of a jump has no gap to fill: the reader's scrolling loads the pages after it
    if (!hasNewer.value) {
      await loadAllNewer(id)
    }
  }

  const upsertConversation = (conversation: ChatConversation) => {
    conversations.value = conversations.value.some(
      ({ id }) => id === conversation.id,
    )
      ? conversations.value.map((entry) =>
          entry.id === conversation.id ? conversation : entry,
        )
      : [...conversations.value, conversation]
  }

  const markDeleted = (messageId: number) => {
    const deletedAt = new Date().toISOString()
    messages.value = messages.value.map((message) => {
      if (message.id === messageId) {
        return { ...message, body: '', deletedAt, reactions: [] }
      }
      if (message.replyTo?.messageId === messageId) {
        return { ...message, replyTo: { ...message.replyTo, firstLine: null } }
      }
      return message
    })
  }

  // true once the server took the message, so the composer keeps the text of a failed send
  const send = async (
    body: string,
    reply?: { messageId: number; ping: boolean },
  ): Promise<boolean> => {
    const id = openId.value
    if (id === null) {
      return false
    }
    const requestBody: SendChatMessageBody = {
      body,
      ...(reply && {
        replyToMessageId: reply.messageId,
        pingReplied: reply.ping,
      }),
    }
    const message = await useApiCall<ChatMessage>(
      `${apiBasePath}/${id}/messages`,
      { method: 'post', body: requestBody },
      messagePath,
    )
    if (!message) {
      return false
    }
    if (openId.value === id) {
      if (hasNewer.value) {
        await reloadNewest(id)
      } else {
        messages.value = mergeMessages(messages.value, [message])
      }
    }
    return true
  }

  const edit = async (id: number, body: string) => {
    const conversationId = openId.value
    if (conversationId === null) {
      return
    }
    const message = await useApiCall<ChatMessage>(
      `${apiBasePath}/${conversationId}/messages/${id}`,
      { method: 'patch', body: { body } },
      messagePath,
    )
    if (message) {
      messages.value = replaceMessage(messages.value, message)
    }
  }

  const remove = async (id: number) => {
    const conversationId = openId.value
    if (conversationId === null) {
      return
    }
    const response = await useApiCall(
      `${apiBasePath}/${conversationId}/messages/${id}`,
      { method: 'delete' },
      messagePath,
    )
    if (response) {
      markDeleted(id)
    }
  }

  // The new reactions come back as an event, so a failed call changes nothing on the screen.
  const toggleReaction = async (id: number, emoji: string) => {
    const conversationId = openId.value
    const message = messages.value.find((entry) => entry.id === id)
    if (conversationId === null || message === undefined) {
      return
    }
    const isReacted = message.reactions.some(
      (reaction) =>
        reaction.emoji === emoji &&
        reaction.userIds.includes(user.value.userId ?? 0),
    )
    await useApiCall(
      `${apiBasePath}/${conversationId}/messages/${id}/reactions/${encodeURIComponent(emoji)}`,
      { method: isReacted ? 'delete' : 'put' },
      messagePath,
    )
  }

  // The pin comes back as an event, so a failed call (e.g. the limit of pins) changes nothing on the screen.
  const pin = async (messageId: number) => {
    await useApiCall(
      `${apiBasePath}/messages/${messageId}/pin`,
      { method: 'put' },
      messagePath,
    )
  }

  const unpin = async (messageId: number) => {
    await useApiCall(
      `${apiBasePath}/messages/${messageId}/pin`,
      { method: 'delete' },
      messagePath,
    )
  }

  // Like the server's rules: a room's moderators pin, a chat group only its owner (a feature's group has none), and
  // either person of a direct message.
  const canPin = (conversation: ChatConversation) => {
    switch (conversation.kind) {
      case ChatConversationKind.ROOM:
        return checkPermissionByRouteName('chatModerate')
      case ChatConversationKind.GROUP:
        return (
          conversation.ownerId !== null &&
          conversation.ownerId === user.value.userId
        )
      case ChatConversationKind.DIRECT:
        return true
      default: {
        const unhandled: never = conversation.kind
        throw new Error(`Unhandled conversation kind ${String(unhandled)}`)
      }
    }
  }

  const openDirect = async (userId: number) => {
    const conversation = await useApiCall<ChatConversation>(
      `${apiBasePath}/direct`,
      { method: 'post', body: { userId } },
      messagePath,
    )
    if (conversation) {
      upsertConversation(conversation)
      await open(conversation.id)
    }
  }

  const createGroup = async (name: string, memberIds: readonly number[]) => {
    const conversation = await useApiCall<ChatConversation>(
      `${apiBasePath}/groups`,
      { method: 'post', body: { name, memberIds } },
      messagePath,
    )
    if (conversation) {
      upsertConversation(conversation)
      await open(conversation.id)
    }
  }

  const editGroup = async (
    id: number,
    change: { name?: string; memberIds?: readonly number[] },
  ) => {
    const response = await useApiCall(
      `${apiBasePath}/groups/${id}`,
      { method: 'patch', body: change },
      messagePath,
    )
    if (response) {
      await loadConversations()
    }
  }

  const leave = async (id: number) => {
    const response = await useApiCall(
      `${apiBasePath}/groups/${id}/leave`,
      { method: 'post' },
      messagePath,
    )
    if (response) {
      await loadConversations()
    }
  }

  const block = async (userId: number) => {
    const response = await useApiCall(
      '/profile/chat-blocks',
      { method: 'post', body: { userId } },
      messagePath,
    )
    if (response) {
      blockedIds.value = new Set([...blockedIds.value, userId])
      // the server no longer counts the blocked user's unread messages
      await loadConversations()
    }
  }

  // A window that shows the page but lacks the focus (another window or app in front of it) counts as not looked
  // at, so the blip still sounds there; reading follows the visibility alone.
  const isWatched = (conversationId: number) => {
    return (
      openId.value === conversationId &&
      document.visibilityState === 'visible' &&
      document.hasFocus()
    )
  }

  // Counts the message in the sidebar without a request and like the server, so a refetch on conversation.changed
  // doesn't flip the count: an own message reads the conversation, a blocked author's counts nothing.
  const countCreated = (message: ChatMessage, isSeen: boolean) => {
    const viewerId = user.value.userId
    const isOwn = message.authorId === viewerId
    const isCounted = !isSeen && !blockedIds.value.has(message.authorId)
    const isMentioned =
      viewerId !== null && message.mentionedUserIds.includes(viewerId)
    conversations.value = conversations.value.map((conversation) => {
      if (conversation.id !== message.conversationId) {
        return conversation
      }
      if (isOwn) {
        return {
          ...conversation,
          unreadCount: 0,
          mentionCount: 0,
          lastMessageId: message.id,
          lastReadMessageId: message.id,
        }
      }
      if (!isCounted) {
        return { ...conversation, lastMessageId: message.id }
      }
      return {
        ...conversation,
        ...countCreatedMessage(conversation, message, {
          viewerId,
          blockedIds: [...blockedIds.value],
        }),
        mentionCount: Math.min(
          conversation.mentionCount + Number(isMentioned),
          CHAT_UNREAD_CAP + 1,
        ),
      }
    })
  }

  // The viewer read the conversation on another device or tab.
  const handleRead = async (conversationId: number, messageId: number) => {
    const conversation = conversations.value.find(
      ({ id }) => id === conversationId,
    )
    if (conversation === undefined) {
      return
    }
    markedIds.set(
      conversationId,
      Math.max(markedIds.get(conversationId) ?? 0, messageId),
    )
    // read up to a message before the newest leaves some unread, which only the server can count
    if ((conversation.lastMessageId ?? 0) > messageId) {
      await loadConversations()
      return
    }
    conversations.value = conversations.value.map((entry) =>
      entry.id === conversationId
        ? {
            ...entry,
            unreadCount: 0,
            mentionCount: 0,
            lastReadMessageId: messageId,
          }
        : entry,
    )
  }

  const handleCreated = async (message: ChatMessage) => {
    const isKnown = conversations.value.some(
      ({ id }) => id === message.conversationId,
    )
    if (!isKnown) {
      // a conversation the sidebar doesn't know yet, e.g. the first direct message of a partner
      await loadConversations()
    }
    const isOpen = openId.value === message.conversationId
    // while the window ends before the newest message, an append would leave a gap: scrolling down loads it
    const isWindow = hasNewer.value || jump.isPending
    if (isOpen && !isWindow) {
      messages.value = mergeMessages(messages.value, [message])
    } else if (isOpen) {
      droppedWhileLoading.isDropped = true
    }
    const isSeen =
      isOpen &&
      !isWindow &&
      readState.isAtBottom &&
      document.visibilityState === 'visible'
    // the refetched sidebar already counts the message
    if (isKnown) {
      countCreated(message, isSeen)
    }
    if (isSeen) {
      await markRead()
    }
    const conversation = conversations.value.find(
      ({ id }) => id === message.conversationId,
    )
    if (conversation) {
      notify(message, {
        isRoom: conversation.kind === ChatConversationKind.ROOM,
        isBlocked: blockedIds.value.has(message.authorId),
        isWatched: isWatched(message.conversationId),
      })
    }
  }

  // The archive deleted the chat groups and direct messages, so an open one closes with the sidebar's reload, and
  // emptied the chat rooms, so an open one shows its messages of now.
  const handleArchived = async () => {
    await Promise.all([loadConversations(), loadUsers()])
    const id = openId.value
    if (id === null) {
      return
    }
    messages.value = []
    pins.value = []
    hasOlder.value = false
    hasNewer.value = false
    const payload = await fetchPage(id, {})
    if (openId.value !== id || !payload) {
      return
    }
    messages.value = mergeMessages(payload.messages, messages.value)
    pins.value = payload.pins
    hasOlder.value = payload.messages.length >= CHAT_PAGE_LIMIT
  }

  const handleEvent = async (event: ChatEvent) => {
    switch (event.kind) {
      case 'message.created':
        await handleCreated(event.message)
        break
      case 'message.edited':
        if (openId.value === event.conversationId) {
          messages.value = replaceMessage(messages.value, event.message)
          pins.value = pins.value.map((known) =>
            known.messageId === event.message.id
              ? { ...known, body: event.message.body }
              : known,
          )
        }
        break
      case 'message.deleted':
        if (openId.value === event.conversationId) {
          markDeleted(event.messageId)
          pins.value = withoutPin(pins.value, event.messageId)
        }
        break
      case 'message.pinned':
        if (openId.value === event.conversationId) {
          pins.value = [
            event.pin,
            ...withoutPin(pins.value, event.pin.messageId),
          ]
        }
        break
      case 'message.unpinned':
        if (openId.value === event.conversationId) {
          pins.value = withoutPin(pins.value, event.messageId)
        }
        break
      case 'reactions.changed':
        if (openId.value === event.conversationId) {
          messages.value = messages.value.map((message) =>
            message.id === event.messageId
              ? { ...message, reactions: event.reactions }
              : message,
          )
        }
        break
      case 'conversation.changed':
        await loadConversations()
        break
      case 'conversation.read':
        await handleRead(event.conversationId, event.messageId)
        break
      case 'party.archived':
        await handleArchived()
        break
      case 'presence.changed': {
        const online = new Set(onlineIds.value)
        if (event.state !== 'offline') {
          online.add(event.userId)
        } else {
          online.delete(event.userId)
        }
        onlineIds.value = online
        break
      }
      default: {
        const unhandled: never = event
        throw new Error(`Unhandled chat event ${JSON.stringify(unhandled)}`)
      }
    }
  }

  const reload = async () => {
    await Promise.all([
      loadConversations(),
      loadPresence(),
      loadUsers(),
      loadBlocks(),
      loadPreferences(),
    ])
  }

  // resolves once the first load is through, for a page that waits for the sidebar and a spec
  let loaded: Promise<void> = Promise.resolve()

  if (!import.meta.server) {
    const { $liveUpdates } = useNuxtApp()
    loaded = reload()
    const unsubscribes = [
      $liveUpdates.onChat((event) => {
        handleEvent(event).catch(logFailure)
      }),
      $liveUpdates.onReconnect(() => {
        // the events of the gap are lost, so everything the events keep up to date loads again, the blocks too, as
        // the badge counts with them once the page is closed
        Promise.all([
          loadConversations(),
          loadPresence(),
          loadBlocks(),
          loadPreferences(),
          catchUp(),
        ]).catch(logFailure)
      }),
    ]
    useEventListener(document, 'visibilitychange', () => {
      markRead().catch(logFailure)
    })
    // While the page is open, the badge leaves the events to it. A new generation drops a badge answer that is on its
    // way, as it may have been read before the page wrote its count.
    sharedUnread.value.pages += 1
    sharedUnread.value.generation += 1
    onScopeDispose(() => {
      sharedUnread.value.pages -= 1
      sharedUnread.value.generation += 1
      unsubscribes.forEach((unsubscribe) => {
        unsubscribe()
      })
    })
  }

  return {
    conversations,
    openId,
    messages,
    pins,
    hasOlder,
    hasNewer,
    onlineIds,
    users,
    viewer,
    blockedIds,
    totalUnread,
    ready: loaded,
    open,
    openAt,
    loadOlder,
    loadNewer,
    jumpTo,
    setAtBottom,
    send,
    edit,
    remove,
    toggleReaction,
    pin,
    unpin,
    canPin,
    openDirect,
    createGroup,
    editGroup,
    leave,
    block,
  }
}
