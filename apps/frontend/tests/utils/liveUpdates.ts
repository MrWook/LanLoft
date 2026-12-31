import { vi, type Mock } from 'vitest'
import { ref, type Ref } from 'vue'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { LiveUpdates } from '~/utils/createLiveUpdates'

// Stands in for the connection of plugins/liveUpdates.client.ts as useNuxtApp().$liveUpdates, see tests/setup/nuxt.ts.
// Disconnected unless a spec connects it, so the pages poll like without live updates.
interface FakeLiveUpdates extends LiveUpdates {
  isConnected: Ref<boolean>
  publish: (...topics: LiveUpdateTopic[]) => void
  publishChat: (event: ChatEvent) => void
  publishReconnect: () => void
  publishSessionEnded: () => void
  connect: Mock<() => void>
  reconnect: Mock<() => void>
  sendPresence: Mock<LiveUpdates['sendPresence']>
}

export const createFakeLiveUpdates = (): FakeLiveUpdates => {
  const listeners = new Map<LiveUpdateTopic, Set<() => void>>()
  const chatListeners = new Set<(event: ChatEvent) => void>()
  const reconnectListeners = new Set<() => void>()
  const sessionEndedListeners = new Set<() => void>()

  return {
    isConnected: ref(false),
    subscribe(topic, listener) {
      if (!listeners.has(topic)) {
        listeners.set(topic, new Set())
      }
      listeners.get(topic)!.add(listener)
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
    connect: vi.fn(),
    reconnect: vi.fn(),
    sendPresence: vi.fn(),
    publishChat(event) {
      chatListeners.forEach((listener) => {
        listener(event)
      })
    },
    publishReconnect() {
      reconnectListeners.forEach((listener) => {
        listener()
      })
    },
    publishSessionEnded() {
      sessionEndedListeners.forEach((listener) => {
        listener()
      })
    },
    // like one message of the backend, it calls a listener of several of the topics once
    publish(...topics) {
      const toCall = new Set<() => void>()
      topics.forEach((topic) => {
        listeners.get(topic)?.forEach((listener) => {
          toCall.add(listener)
        })
      })
      toCall.forEach((listener) => {
        listener()
      })
    },
  }
}

const getFake = () => {
  return useNuxtApp().$liveUpdates as FakeLiveUpdates
}

// As if the backend reported a change of the topics in one message
export const publishLiveUpdate = (...topics: LiveUpdateTopic[]) => {
  getFake().publish(...topics)
}

export const setLiveUpdatesConnected = (isConnected: boolean) => {
  getFake().isConnected.value = isConnected
}

// As if the backend pushed a chat event
export const publishChatEvent = (event: ChatEvent) => {
  getFake().publishChat(event)
}

// As if the socket opened again after it dropped
export const publishLiveUpdatesReconnect = () => {
  getFake().publishReconnect()
}

// As if the socket opened again after the backend closed it because the session changed in another tab
export const publishLiveUpdatesSessionEnded = () => {
  getFake().publishSessionEnded()
}

// The socket the fake stands for, to see that a login or a logout renewed it
export const getReconnectSpy = () => {
  return getFake().reconnect
}

// What the page told the backend about its activity
export const getSendPresenceSpy = () => {
  return getFake().sendPresence
}
