import { ref, watch } from 'vue'
import type {
  AuditLogEntry,
  AuditLogFilter,
  AuditScope,
  ListAuditLogPayload,
} from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import useApiCall from '~/composables/utils/useApiCall'

type Filter = Omit<AuditLogFilter, 'beforeId' | 'scope'> & {
  scope: AuditScope | 'all'
}

export default function useAuditLog() {
  const entries = ref<AuditLogEntry[]>([])
  const usernames = ref<string[]>([])
  const routeNames = ref<string[]>([])
  const hasMore = ref(false)
  const isLoading = ref(false)
  const isLoadFailed = ref(false)
  // The attendees' own actions are the bulk of the log, so the page starts with the staff's.
  const filter = ref<Filter>({ scope: 'staff' })

  // An empty field is no filter, and the scope all is a missing one, as the route reads a missing scope as both.
  const buildQuery = (beforeId?: number): AuditLogFilter => {
    const { scope, username, routeName, targetId, until } = filter.value
    return {
      ...(scope !== 'all' && { scope }),
      ...(username && { username }),
      ...(routeName && { routeName }),
      ...(targetId && { targetId }),
      ...(until && { until }),
      ...(beforeId && { beforeId }),
    }
  }

  // A slow answer to an earlier filter must not overwrite a newer one, so every reload counts and an answer of an older
  // one, or a page that was asked for before the reload, is dropped.
  let generation = 0
  let pendingCalls = 0

  const fetchPage = async (beforeId?: number) => {
    pendingCalls += 1
    isLoading.value = true
    try {
      return await useApiCall<ListAuditLogPayload>('/admin/audit-log', {
        query: buildQuery(beforeId),
      })
    } finally {
      pendingCalls -= 1
      isLoading.value = pendingCalls > 0
    }
  }

  // The query the shown rows answer. A failed reload of it keeps them, as they are still what was asked for, but the
  // rows of another filter would pass for its result, so a failed reload of a new filter empties the list and says so.
  let shownQuery: string | undefined
  const reload = async () => {
    generation += 1
    const own = generation
    const query = JSON.stringify(buildQuery())
    const response = await fetchPage()
    if (own !== generation) {
      return
    }
    if (!response) {
      if (query !== shownQuery) {
        entries.value = []
        hasMore.value = false
        isLoadFailed.value = true
      }
      return
    }
    shownQuery = query
    isLoadFailed.value = false
    entries.value = response.entries
    // Only the first page brings the options, a page after it leaves them as they are.
    usernames.value = response.usernames ?? usernames.value
    routeNames.value = response.routeNames ?? routeNames.value
    hasMore.value = response.hasMore
  }

  const loadMore = async () => {
    const lastEntry = entries.value.at(-1)
    if (!lastEntry) {
      return
    }
    const own = generation
    const response = await fetchPage(lastEntry.id)
    if (!response || own !== generation) {
      return
    }
    entries.value = [...entries.value, ...response.entries]
    hasMore.value = response.hasMore
  }

  watch(filter, () => void reload(), { deep: true })

  return {
    entries,
    usernames,
    routeNames,
    filter,
    hasMore,
    isLoading,
    isLoadFailed,
    reload,
    loadMore,
  }
}
