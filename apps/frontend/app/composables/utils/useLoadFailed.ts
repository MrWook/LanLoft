import { computed, ref, watch, type Ref } from 'vue'

// Tells a load that failed from a list that is empty: useApiCall resolves null when a request fails, which would
// otherwise show as "nothing here". True only while nothing has arrived yet, since useLastLoaded keeps showing the last
// data after a failed reload. Undefined is a load still on its way.
const useLoadFailed = (data: Ref<unknown>) => {
  const hasArrived = ref(false)
  watch(
    data,
    (response) => {
      if (response !== null && response !== undefined) {
        hasArrived.value = true
      }
    },
    // Synchronous, so an answer that a failed reload replaces within the same tick still counts as arrived.
    { immediate: true, flush: 'sync' },
  )
  return computed(() => !hasArrived.value && data.value === null)
}

export default useLoadFailed
