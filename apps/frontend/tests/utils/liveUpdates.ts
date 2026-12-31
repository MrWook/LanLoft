import { ref, type Ref } from 'vue'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { LiveUpdates } from '~/utils/createLiveUpdates'

// Stands in for the connection of plugins/liveUpdates.client.ts as useNuxtApp().$liveUpdates, see tests/setup/nuxt.ts.
// Disconnected unless a spec connects it, so the pages poll like without live updates.
interface FakeLiveUpdates extends LiveUpdates {
  isConnected: Ref<boolean>
  publish: (...topics: LiveUpdateTopic[]) => void
}

export const createFakeLiveUpdates = (): FakeLiveUpdates => {
  const listeners = new Map<LiveUpdateTopic, Set<() => void>>()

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
