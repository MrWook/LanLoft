import { computed, type Ref } from 'vue'
import { useIntervalFn, useTimeoutFn, useWebSocket } from '@vueuse/core'
import {
  LIVE_UPDATES_PING,
  LIVE_UPDATES_PONG,
  type LiveUpdatesMessage,
  type LiveUpdateTopic,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

type Listener = () => void

export interface LiveUpdates {
  // the pages poll while it is false, see useLiveUpdates
  isConnected: Readonly<Ref<boolean>>
  // returns the function to unsubscribe
  subscribe: (topic: LiveUpdateTopic, listener: Listener) => () => void
}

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

const getTopics = (data: unknown): LiveUpdateTopic[] => {
  try {
    const message = JSON.parse(String(data)) as LiveUpdatesMessage | null
    // the chat events are for the chat's own listener
    return message?.type === 'topics' && Array.isArray(message.topics)
      ? message.topics
      : []
  } catch {
    return []
  }
}

// The connection to the live updates of the backend, which names the topics whose data changed
const createLiveUpdates = (apiUrl: string): LiveUpdates => {
  const listeners = new Map<LiveUpdateTopic, Set<Listener>>()
  // what changed while disconnected isn't sent again, so every page refreshes once reconnected
  let hasMissedUpdates = false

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

  const { status } = useWebSocket(getUrl(apiUrl), {
    autoReconnect: { delay: reconnectDelay },
    heartbeat: {
      message: LIVE_UPDATES_PING,
      responseMessage: LIVE_UPDATES_PONG,
      pongTimeout,
      scheduler: (callback) =>
        useIntervalFn(callback, heartbeatInterval, { immediate: false }),
    },
    onConnected() {
      if (hasMissedUpdates) {
        hasMissedUpdates = false
        notifyLater([...listeners.keys()])
      }
    },
    onDisconnected() {
      hasMissedUpdates = true
    },
    onMessage(_ws, event) {
      notifyLater(getTopics(event.data))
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
  }
}

export default createLiveUpdates
