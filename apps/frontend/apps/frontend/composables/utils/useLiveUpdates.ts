import { onScopeDispose } from 'vue'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import pollInterval from '~/utils/pollInterval'

// Refreshes the data of a page whenever the backend reports a change of the topic. While the connection is down
// (e.g. the backend restarts), it polls instead.
const useLiveUpdates = (
  topic: LiveUpdateTopic,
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

  const unsubscribe = $liveUpdates.subscribe(topic, () => {
    void refresh()
  })
  onScopeDispose(unsubscribe)
}

export default useLiveUpdates
