import { computed, type Ref } from 'vue'
import { useIntervalFn, useTimeoutFn, useWebSocket } from '@vueuse/core'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import type { PresenceClientMessage } from '@repo/shared/src/api/general/chat/chat.schema'
import {
  LIVE_UPDATES_PING,
  LIVE_UPDATES_PONG,
  type LiveUpdatesMessage,
  LiveUpdateTopic,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

type Listener = () => void

export interface LiveUpdates {
  // the pages poll while it is false, see useLiveUpdates
  isConnected: Readonly<Ref<boolean>>
  // returns the function to unsubscribe
  subscribe: (topic: LiveUpdateTopic, listener: Listener) => () => void
  // called at once for every chat event, without the random wait of the topics; returns the function to unsubscribe
  onChat: (listener: (event: ChatEvent) => void) => () => void
  // called on every open after the first, since the chat missed events while the socket was down
  onReconnect: (listener: Listener) => () => void
  // called once the socket opened again after the backend closed it because the session or the rights changed, e.g. a
  // logout or a view-as in another tab; returns the function to unsubscribe
  onSessionEnded: (listener: Listener) => () => void
  // tells the backend whether a tab of the user is in use; a message sent while the socket is closed waits in the buffer and goes out on the next open
  sendPresence: (state: PresenceClientMessage['state']) => void
  // Opens the socket for the first time. The plugin waits with it until the first page is hydrated, see
  // liveUpdates.client.ts.
  connect: () => void
  // Closes the socket and opens a new one, so it carries the cookie of the session that just began or ended
  reconnect: () => void
}

// The backend closes a socket with this code when the session or the rights of its user changed
const SESSION_ENDED_CODE = 4001

// A connection that drops silently (e.g. a laptop that went to sleep) still looks open, the missing pong gives it
// away. The ping also keeps a proxy in between from closing the idle connection.
const heartbeatInterval = 30000
const pongTimeout = 10000
// doubles with every failed attempt, so a backend that is down for longer isn't flooded
const reconnectDelay = (attempt: number) => {
  return Math.min(1000 * 2 ** (attempt - 1), 30000)
}
// The backend sends a message to every browser at the same moment, so with 100+ attendees a busy topic (ORDERS,
// PLAYING) would bring all their refetches in the same instant. A random wait of up to this long spreads them out.
const maxRefreshDelay = 1000

// The api url is absolute, or relative to the page when the backend is served by the same host
const getUrl = (apiUrl: string) => {
  const url = new URL(`${apiUrl}/api/live-updates`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

const isObject = (value: unknown): value is object => {
  return typeof value === 'object' && value !== null
}

const isLiveUpdatesMessage = (value: unknown): value is LiveUpdatesMessage => {
  if (!isObject(value) || !('type' in value)) {
    return false
  }
  if (value.type === 'topics') {
    return 'topics' in value && Array.isArray(value.topics)
  }
  return value.type === 'chat' && 'event' in value && isObject(value.event)
}

const parseMessage = (data: unknown): LiveUpdatesMessage | null => {
  try {
    const message: unknown = JSON.parse(String(data))
    return isLiveUpdatesMessage(message) ? message : null
  } catch {
    return null
  }
}

// The connection to the live updates of the backend, which names the topics whose data changed
const createLiveUpdates = (apiUrl: string): LiveUpdates => {
  const listeners = new Map<LiveUpdateTopic, Set<Listener>>()
  // What changed while disconnected isn't sent again, so every page refreshes once reconnected. The first open
  // refreshes as well: the service worker answers a navigation that takes longer than its timeout with the page it
  // cached, maybe hours ago, and no topic would correct that page until its data changes again.
  let hasMissedUpdates = true
  let hasConnected = false
  const chatListeners = new Set<(event: ChatEvent) => void>()
  const reconnectListeners = new Set<Listener>()
  const sessionEndedListeners = new Set<Listener>()
  // Set by a close with SESSION_ENDED_CODE, so the next open runs the session ended listeners with the new cookie
  let hasSessionEnded = false

  // A page that follows several topics subscribes one listener to each, and a message often names more than one of
  // them (a seat change publishes SEATING and ATTENDEES), so the set calls that listener once, not once per topic.
  const notify = (topics: LiveUpdateTopic[]) => {
    const toCall = new Set<Listener>()
    topics.forEach((topic) => {
      listeners.get(topic)?.forEach((listener) => {
        toCall.add(listener)
      })
    })
    toCall.forEach((listener) => {
      listener()
    })
  }

  // The topics of the messages that arrive during the wait join its one refresh
  const pendingTopics = new Set<LiveUpdateTopic>()
  const { isPending, start } = useTimeoutFn(
    () => {
      const topics = [...pendingTopics]
      pendingTopics.clear()
      notify(topics)
    },
    () => Math.random() * maxRefreshDelay,
    { immediate: false },
  )
  const notifyLater = (topics: LiveUpdateTopic[]) => {
    topics.forEach((topic) => {
      pendingTopics.add(topic)
    })
    if (pendingTopics.size > 0 && !isPending.value) {
      start()
    }
  }

  // a listener that throws must not keep the others from their event
  const notifyChat = (event: ChatEvent) => {
    chatListeners.forEach((listener) => {
      try {
        listener(event)
      } catch (error) {
        console.error(error)
      }
    })
  }

  const { status, open, send } = useWebSocket(getUrl(apiUrl), {
    immediate: false,
    autoReconnect: { delay: reconnectDelay },
    heartbeat: {
      message: LIVE_UPDATES_PING,
      responseMessage: LIVE_UPDATES_PONG,
      pongTimeout,
      scheduler: (callback) =>
        useIntervalFn(callback, heartbeatInterval, { immediate: false }),
    },
    onConnected() {
      if (hasConnected) {
        reconnectListeners.forEach((listener) => {
          listener()
        })
      }
      hasConnected = true
      if (hasSessionEnded) {
        hasSessionEnded = false
        sessionEndedListeners.forEach((listener) => {
          listener()
        })
      }
      if (hasMissedUpdates) {
        hasMissedUpdates = false
        // A restart is no data to refetch: its listeners reload the page, which every logout would do then, as it
        // opens a new socket.
        notifyLater(
          [...listeners.keys()].filter(
            (topic) => topic !== LiveUpdateTopic.SERVER_RESTART,
          ),
        )
      }
    },
    onDisconnected(_ws, event) {
      hasMissedUpdates = true
      // The session or the rights changed, so the new socket should carry the current cookie without the backoff.
      // open() closes the old socket, which keeps the vueuse reconnect from starting a second one.
      if (event.code === SESSION_ENDED_CODE) {
        hasSessionEnded = true
        open()
      }
    },
    onMessage(_ws, event) {
      const message = parseMessage(event.data)
      if (message?.type === 'topics') {
        notifyLater(message.topics)
      } else if (message?.type === 'chat') {
        notifyChat(message.event)
      }
    },
  })

  return {
    isConnected: computed(() => status.value === 'OPEN'),
    subscribe(topic, listener) {
      const topicListeners = listeners.get(topic) ?? new Set()
      listeners.set(topic, topicListeners)
      topicListeners.add(listener)
      return () => {
        listeners.get(topic)?.delete(listener)
      }
    },
    onChat(listener) {
      chatListeners.add(listener)
      return () => {
        chatListeners.delete(listener)
      }
    },
    onReconnect(listener) {
      reconnectListeners.add(listener)
      return () => {
        reconnectListeners.delete(listener)
      }
    },
    onSessionEnded(listener) {
      sessionEndedListeners.add(listener)
      return () => {
        sessionEndedListeners.delete(listener)
      }
    },
    sendPresence(state) {
      const message: PresenceClientMessage = { type: 'presence', state }
      send(JSON.stringify(message))
    },
    connect: open,
    // open() closes the current socket first and starts the backoff over
    reconnect: open,
  }
}

export default createLiveUpdates
