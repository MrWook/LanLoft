import {
  computed,
  effectScope,
  getCurrentScope,
  onScopeDispose,
  watch,
  type EffectScope,
} from 'vue'
import { useEventListener } from '@vueuse/core'

// How long the socket may stay down before the page counts as offline: it opens a moment after the load and a short
// drop reconnects on its own (the same delay as the warning icon of the header).
export const SOCKET_DOWN_DELAY = 5000
const RENDERED_AT_META = 'lanloft-rendered-at'

// The time the server rendered the page, from the meta tag of plugins/renderedAt.server.ts. A page that opens from the
// worker's cache keeps the time of its render, which is what the banner tells.
const readRenderedAt = (): string | null => {
  const content = document
    .querySelector(`meta[name="${RENDERED_AT_META}"]`)
    ?.getAttribute('content')
  return content && !Number.isNaN(Date.parse(content)) ? content : null
}

// One scope per Nuxt app that holds the listeners, so the page registers them once whoever asks, and a spec that
// unmounts its component leaves none behind.
const scopes = new WeakMap<object, EffectScope>()

// Whether the page is cut off from the server: the browser says so, or the live updates stayed down for a while. The
// state is shared, so the banner, the buttons that lock and the api calls all see the same answer, and the page
// refreshes once when both are back, not once per source.
const useOnlineState = () => {
  const isBrowserOnline = useState('online-state-browser', () => true)
  const isSocketDown = useState('online-state-socket', () => false)
  const renderedAtIso = useState<string | null>(
    'online-state-rendered-at',
    () => null,
  )
  // A proxy without websocket support never opens the socket and the page polls instead, so a socket that never
  // connected says nothing, like in useOfflineSince. Only a socket that dropped counts.
  const hasSocketConnected = useState('online-state-socket-seen', () => false)
  const users = useState('online-state-users', () => 0)
  const isOffline = computed(() => !isBrowserOnline.value || isSocketDown.value)

  // the server renders online, the connection lives in the browser
  if (!import.meta.server && getCurrentScope()) {
    if (users.value === 0) {
      const scope = effectScope(true)
      scopes.set(users, scope)
      scope.run(() => {
        const { $liveUpdates } = useNuxtApp()
        isBrowserOnline.value = navigator.onLine
        renderedAtIso.value = readRenderedAt()
        useEventListener(window, 'online', () => {
          isBrowserOnline.value = true
        })
        useEventListener(window, 'offline', () => {
          isBrowserOnline.value = false
        })

        let timer: ReturnType<typeof setTimeout> | undefined
        watch(
          $liveUpdates.isConnected,
          (isConnected) => {
            clearTimeout(timer)
            if (isConnected) {
              hasSocketConnected.value = true
              isSocketDown.value = false
              return
            }
            if (!hasSocketConnected.value) {
              return
            }
            timer = setTimeout(() => {
              isSocketDown.value = true
            }, SOCKET_DOWN_DELAY)
          },
          { immediate: true },
        )
        onScopeDispose(() => {
          clearTimeout(timer)
        })

        watch(isOffline, (isNowOffline, wasOffline) => {
          if (wasOffline && !isNowOffline) {
            renderedAtIso.value = new Date().toISOString()
            void refreshNuxtData()
          }
        })
      })
    }
    users.value += 1
    onScopeDispose(() => {
      users.value -= 1
      if (users.value === 0) {
        scopes.get(users)?.stop()
        scopes.delete(users)
      }
    })
  }

  return {
    isOffline,
    renderedAt: computed(() =>
      renderedAtIso.value === null ? null : new Date(renderedAtIso.value),
    ),
  }
}

export default useOnlineState
