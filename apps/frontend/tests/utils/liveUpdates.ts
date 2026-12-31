import { ref, type Ref } from 'vue'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { LiveUpdates } from '~/utils/createLiveUpdates'

// Stands in for the connection of plugins/liveUpdates.client.ts as useNuxtApp().$liveUpdates, see tests/setup/nuxt.ts.
// Disconnected unless a spec connects it, so the pages poll like without live updates.
interface FakeLiveUpdates extends LiveUpdates {
  isConnected: Ref<boolean>
  publish: (topic: LiveUpdateTopic) => void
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
    publish(topic) {
      listeners.get(topic)?.forEach((listener) => {
        listener()
      })
    },
  }
}

const getFake = () => {
  return useNuxtApp().$liveUpdates as FakeLiveUpdates
}

// As if the backend reported a change of the topic
export const publishLiveUpdate = (topic: LiveUpdateTopic) => {
  getFake().publish(topic)
}

export const setLiveUpdatesConnected = (isConnected: boolean) => {
  getFake().isConnected.value = isConnected
}
