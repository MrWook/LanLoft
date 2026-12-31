import { shallowRef, type Ref } from 'vue'

// useApiCall resolves null when a request fails, e.g. while the backend restarts. Only the first load shows nothing
// then: a failed reload keeps what was shown, so that one failed request neither hides a list nor claims that it is
// empty. Watching the data covers what the server delivered as well, which the browser does not load itself while
// hydrating.
const useLastLoaded = <Data>(
  data: Ref<Data | null | undefined>,
  initial: Data,
): Ref<Data> => {
  const lastLoaded = shallowRef<Data>(initial)
  watch(
    data,
    (response) => {
      if (response !== null && response !== undefined) {
        lastLoaded.value = response
      }
    },
    { immediate: true },
  )
  return lastLoaded
}

export default useLastLoaded
