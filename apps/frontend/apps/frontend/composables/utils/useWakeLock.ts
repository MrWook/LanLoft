import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'

// A kiosk screen must not dim or sleep. The browser drops the lock whenever the tab is hidden, so it is requested
// again once the tab shows. Browsers without the API, or that refuse the request (e.g. on low battery), leave the
// screen to its own settings.
const useWakeLock = () => {
  const active = ref(false)
  let sentinel: WakeLockSentinel | null = null
  let released = false

  const request = async () => {
    if (!('wakeLock' in navigator) || sentinel) {
      return
    }
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (released) {
        await lock.release()
        return
      }
      sentinel = lock
      active.value = true
      lock.addEventListener('release', () => {
        if (sentinel === lock) {
          sentinel = null
          active.value = false
        }
      })
    } catch {
      active.value = false
    }
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void request()
    }
  }

  onMounted(() => {
    void request()
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onBeforeUnmount(() => {
    released = true
    document.removeEventListener('visibilitychange', onVisibilityChange)
    void sentinel?.release()
    sentinel = null
    active.value = false
  })

  return { active: readonly(active) }
}

export default useWakeLock
