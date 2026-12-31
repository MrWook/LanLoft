import { onScopeDispose } from 'vue'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import pollInterval from '~/utils/pollInterval'

// Refreshes the data of a page whenever the backend reports a change of one of the topics. While the connection is
// down (e.g. the backend restarts), it polls instead. A page that follows several topics passes them all in one call,
// so a message naming several of them refreshes once and a dropped connection starts one poll, not one per topic.
const useLiveUpdates = (
  topics: LiveUpdateTopic | LiveUpdateTopic[],
  refresh: () => Promise<void>,
) => {
  // the server renders once, there is nothing to keep up to date
  if (import.meta.server) {
    return
  }
  const { $liveUpdates } = useNuxtApp()

  const poll = useTimeoutPoll(refresh, pollInterval, { immediate: false })
  watch(
    $liveUpdates.isConnected,
    (isConnected) => {
      if (isConnected) {
        poll.pause()
      } else {
        poll.resume()
      }
    },
    { immediate: true },
  )

  // one listener for every topic, which the connection calls once per message
  const listener = () => {
    void refresh()
  }
  const unsubscribes = [topics].flat().map((topic) => {
    return $liveUpdates.subscribe(topic, listener)
  })
  onScopeDispose(() => {
    unsubscribes.forEach((unsubscribe) => {
      unsubscribe()
    })
  })
}

export default useLiveUpdates
