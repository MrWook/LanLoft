import { computed, type Ref } from 'vue'
import { useIntervalFn, useWebSocket } from '@vueuse/core'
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

// The api url is absolute, or relative to the page when the backend is served by the same host
const getUrl = (apiUrl: string) => {
  // eslint-disable-next-line compat/compat
  const url = new URL(`${apiUrl}/api/live-updates`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

const getTopics = (data: unknown): LiveUpdateTopic[] => {
  try {
    const message = JSON.parse(String(data)) as LiveUpdatesMessage | null
    return Array.isArray(message?.topics) ? message.topics : []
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
        notify([...listeners.keys()])
      }
    },
    onDisconnected() {
      hasMissedUpdates = true
    },
    onMessage(_ws, event) {
      notify(getTopics(event.data))
    },
  })

  return {
    isConnected: computed(() => status.value === 'OPEN'),
    subscribe(topic, listener) {
      if (!listeners.has(topic)) {
        listeners.set(topic, new Set())
      }
      listeners.get(topic)!.add(listener)
      return () => {
        listeners.get(topic)?.delete(listener)
      }
    },
  }
}

export default createLiveUpdates
