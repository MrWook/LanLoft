import { computed, shallowRef, watch, type ComputedRef } from 'vue'

export default function useQueryTab<TabName extends string>(
  tabNames: readonly TabName[],
  isAllowed: (tab: TabName) => boolean,
): {
  tabs: ComputedRef<TabName[]>
  activeTab: ComputedRef<TabName | null>
  selectTab: (value: unknown) => void
} {
  const route = useRoute()
  const tabs = computed(() => tabNames.filter(isAllowed))

  const toTabName = (value: unknown): TabName | null => {
    const text: unknown = Array.isArray(value) ? value[0] : value
    return tabNames.find((name) => name === text) ?? null
  }

  // The tab of the address or of the click, as it came. Without one, or with one the viewer may not open, the first tab
  // of the viewer opens.
  const requestedTab = shallowRef<unknown>(route.query.tab)
  watch(
    () => route.query.tab,
    (tab) => {
      requestedTab.value = tab
    },
  )
  const activeTab = computed<TabName | null>(() => {
    const requested = toTabName(requestedTab.value)
    if (requested && isAllowed(requested)) {
      return requested
    }
    return tabs.value[0] ?? null
  })

  const selectTab = (value: unknown) => {
    const tab = toTabName(value)
    if (!tab) {
      return
    }
    requestedTab.value = tab
    // no history entry per tab, the way back leaves the page
    void navigateTo({ query: { ...route.query, tab } }, { replace: true })
  }

  return { tabs, activeTab, selectTab }
}
