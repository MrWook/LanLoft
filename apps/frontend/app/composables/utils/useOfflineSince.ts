import {
  computed,
  onMounted,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue'

// A page that keeps the last data (useLastLoaded) looks live when the device lost the network, e.g. the big screen
// would show ended entries under a running clock. This tells since when it is cut off: the live updates are down and
// the latest request failed as well. Either alone is no reason: without the websocket (a proxy that does not pass it)
// the page polls and stays current, and a request that failed while the websocket is up misses no push.
// Null while the page is current.
const useOfflineSince = (
  data: Readonly<Ref<unknown>>,
): ComputedRef<Date | null> => {
  const { $liveUpdates } = useNuxtApp()
  // useApiCall resolves null when a request fails, undefined is a load still on its way
  const isCutOff = computed(
    () => !$liveUpdates.isConnected.value && data.value === null,
  )
  const since = ref<Date | null>(null)
  // in the browser only, where the connection lives
  onMounted(() => {
    watch(
      isCutOff,
      (isOffline) => {
        if (!isOffline) {
          since.value = null
          return
        }
        since.value ??= new Date()
      },
      { immediate: true },
    )
  })
  return computed(() => since.value)
}

export default useOfflineSince
