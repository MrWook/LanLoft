import { onScopeDispose } from 'vue'
import {
  SEARCH_TEXT_MIN_LENGTH,
  type SearchPayload,
  type SearchQuerystringSchema,
} from '@repo/shared/src/api/search/search.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'

export const SEARCH_DEBOUNCE_MS = 300

// The text of the app bar's search field and what the server found for it. A request goes out once the text rests for
// the debounce time, and only the answer for the latest text is kept.
const useGlobalSearch = () => {
  const { locale } = useI18n()
  // the field's clear button sets null
  const text = ref<string | null>('')
  const groups = ref<SearchPayload['groups']>([])
  const isLoading = ref(false)
  const newestRequest = useNewestRequest()
  let timer: ReturnType<typeof setTimeout> | undefined

  const load = async (query: string) => {
    isLoading.value = true
    const querystring: SearchQuerystringSchema = {
      q: query,
      language: locale.value,
    }
    const payload = await newestRequest(
      async () =>
        await useApiCall<SearchPayload>('/search', { query: querystring }),
    )
    // an older request, or a text that changed while the request was on its way
    if (payload === undefined || query !== (text.value ?? '').trim()) {
      return
    }
    isLoading.value = false
    // a failed request (null) keeps what is shown
    if (payload) {
      groups.value = payload.groups
    }
  }

  const search = () => {
    clearTimeout(timer)
    const query = (text.value ?? '').trim()
    if (query.length < SEARCH_TEXT_MIN_LENGTH) {
      groups.value = []
      isLoading.value = false
      return
    }
    timer = setTimeout(() => {
      void load(query)
    }, SEARCH_DEBOUNCE_MS)
  }

  watch(text, search)
  // The hits carry the titles and texts of the language asked for, so a switch asks again for the text shown
  watch(locale, search)
  onScopeDispose(() => {
    clearTimeout(timer)
  })

  return { text, groups, isLoading }
}

export default useGlobalSearch
