import { effectScope, onScopeDispose, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import {
  PRESENCE_IDLE_MS,
  type PresenceClientMessage,
} from '@repo/shared/src/api/general/chat/chat.schema'
import useUser from '~/composables/useUser'

type Activity = PresenceClientMessage['state']

// A burst of input (a moving pointer, a scrolling wheel) restarts the idle timer once a second, not on every event.
const INPUT_THROTTLE_MS = 1000
const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel'] as const

// Tells the backend when the tab of a logged-in user goes idle (no input for PRESENCE_IDLE_MS, or the tab is hidden)
// and when it is in use again, so the presence of the user shows as online or away. Only the change is sent, never
// every input. Started once by the default layout.
export default function usePresenceActivity() {
  // the server renders once, there is no tab to watch
  if (import.meta.server) {
    return
  }
  const { $liveUpdates } = useNuxtApp()
  const { user } = useUser()

  watch(
    () => user.value.isLoggedIn,
    (isLoggedIn, _before, onCleanup) => {
      if (!isLoggedIn) {
        return
      }
      const scope = effectScope()
      onCleanup(() => {
        scope.stop()
      })
      scope.run(() => {
        // a new socket starts as active on the backend
        const state: { sent: Activity; lastInputAt: number } = {
          sent: 'active',
          lastInputAt: 0,
        }
        let idleTimer: ReturnType<typeof setTimeout> | undefined

        const report = (activity: Activity) => {
          if (state.sent === activity) {
            return
          }
          state.sent = activity
          $liveUpdates.sendPresence(activity)
        }
        const startIdleTimer = () => {
          clearTimeout(idleTimer)
          idleTimer = setTimeout(() => {
            report('idle')
          }, PRESENCE_IDLE_MS)
        }
        const isHidden = () => document.visibilityState === 'hidden'

        const onInput = () => {
          // a hidden tab gets no input of the user, an event of it must not make the tab active
          if (isHidden()) {
            return
          }
          const now = Date.now()
          if (
            state.sent === 'active' &&
            now - state.lastInputAt < INPUT_THROTTLE_MS
          ) {
            return
          }
          state.lastInputAt = now
          report('active')
          startIdleTimer()
        }
        const onVisibilityChange = () => {
          if (isHidden()) {
            clearTimeout(idleTimer)
            report('idle')
            return
          }
          state.lastInputAt = Date.now()
          report('active')
          startIdleTimer()
        }

        useEventListener(document, [...INPUT_EVENTS], onInput, {
          passive: true,
        })
        useEventListener(document, 'visibilitychange', onVisibilityChange)
        // the new socket of a reconnect starts as active, so an idle tab says so again
        const unsubscribe = $liveUpdates.onReconnect(() => {
          if (state.sent === 'idle') {
            $liveUpdates.sendPresence('idle')
          }
        })
        onScopeDispose(() => {
          clearTimeout(idleTimer)
          unsubscribe()
        })

        if (isHidden()) {
          report('idle')
        } else {
          startIdleTimer()
        }
      })
    },
    { immediate: true },
  )
}
