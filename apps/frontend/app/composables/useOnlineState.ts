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
// How long the page waits for the first connection of the socket before it asks the server itself, and how often it
// asks again while that fails.
export const PROBE_DELAY = 5000
export const PROBE_RETRY_DELAY = 15000
export const PROBE_TIMEOUT = 5000
// A small public read of the api. It lies outside the paths of the worker's cache (nuxt.config.ts), so the answer comes
// from the network or not at all.
const PROBE_ROUTE = '/api/types'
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

// Whether the page is cut off from the server: the browser says so, the live updates stayed down for a while, or the
// socket never opened and a request to the server fails too (the worker served the page from its cache while the server
// restarts or the Wi-Fi has no way out). The state is shared, so the banner, the buttons that lock and the api calls all see the same answer, and the page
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
  const isProbeFailed = useState('online-state-probe-failed', () => false)
  const users = useState('online-state-users', () => 0)
  const nuxtApp = useNuxtApp()
  const isOffline = computed(
    () => !isBrowserOnline.value || isSocketDown.value || isProbeFailed.value,
  )

  // the server renders online, the connection lives in the browser
  if (!import.meta.server && getCurrentScope()) {
    if (users.value === 0) {
      const scope = effectScope(true)
      scopes.set(nuxtApp, scope)
      scope.run(() => {
        const { $liveUpdates } = nuxtApp
        isBrowserOnline.value = navigator.onLine
        renderedAtIso.value = readRenderedAt()
        useEventListener(window, 'online', () => {
          isBrowserOnline.value = true
        })
        useEventListener(window, 'offline', () => {
          isBrowserOnline.value = false
        })

        // One request, not a socket: any answer of the server, even an error, shows that it can be reached (a proxy without
        // websocket support answers, and the page polls then). Only a request that gets no response counts as offline.
        let probeTimer: ReturnType<typeof setTimeout> | undefined
        const lifetime = { isStopped: false }
        const probe = async () => {
          let isReachable = true
          try {
            await fetch(`${useRuntimeConfig().public.apiUrl}${PROBE_ROUTE}`, {
              cache: 'no-store',
              credentials: 'include',
              // a black-holed server never answers, which would leave the verdict open for good
              signal: AbortSignal.timeout(PROBE_TIMEOUT),
            })
          } catch {
            isReachable = false
          }
          // the socket opened or the page closed while the request ran
          if (lifetime.isStopped || hasSocketConnected.value) {
            return
          }
          isProbeFailed.value = !isReachable
          if (!isReachable) {
            probeTimer = setTimeout(() => {
              void probe()
            }, PROBE_RETRY_DELAY)
          }
        }
        if (!$liveUpdates.isConnected.value) {
          probeTimer = setTimeout(() => {
            void probe()
          }, PROBE_DELAY)
        }

        let timer: ReturnType<typeof setTimeout> | undefined
        watch(
          $liveUpdates.isConnected,
          (isConnected) => {
            clearTimeout(timer)
            if (isConnected) {
              clearTimeout(probeTimer)
              hasSocketConnected.value = true
              isSocketDown.value = false
              isProbeFailed.value = false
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
          lifetime.isStopped = true
          clearTimeout(timer)
          clearTimeout(probeTimer)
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
        scopes.get(nuxtApp)?.stop()
        scopes.delete(nuxtApp)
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
