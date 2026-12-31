import {
  getCurrentInstance,
  nextTick,
  onMounted,
  onScopeDispose,
  type Ref,
} from 'vue'

export const HIGHLIGHT_MS = 3000

// Scrolls to the item that the `highlight` query names (`[data-highlight-id]`) and marks it for a few seconds, so a
// hit of the global search shows where it points. The page says when its list is there; the live refresh flips that
// again, which must not scroll a second time, so every query value is handled once.
const useHighlight = (isReady: Ref<boolean>) => {
  const route = useRoute()
  const highlightedId = ref<string | null>(null)
  // A page with data from the server is ready before its elements exist.
  const isInComponent = Boolean(getCurrentInstance())
  const isMounted = ref(!isInComponent)
  if (isInComponent) {
    onMounted(() => {
      isMounted.value = true
    })
  }
  let handledId: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const queryId = () => {
    const { highlight } = route.query
    const value = Array.isArray(highlight) ? highlight.at(0) : highlight
    return value === '' ? null : (value ?? null)
  }

  // A page may render an item twice, e.g. the timetable as a calendar and as a list of which CSS hides one.
  const findElement = (id: string) => {
    const elements = [
      ...document.querySelectorAll<HTMLElement>(
        `[data-highlight-id="${id.replace(/["\\]/g, '\\$&')}"]`,
      ),
    ]
    return (
      elements.find((element) => element.getClientRects().length > 0) ??
      elements.at(0)
    )
  }

  const run = async () => {
    const id = queryId()
    // the server renders no document, and a handled value stays handled
    if (
      !id ||
      !isReady.value ||
      !isMounted.value ||
      id === handledId ||
      import.meta.server
    ) {
      return
    }
    // the list is in the document only after its render
    await nextTick()
    const element = findElement(id)
    if (!element || id !== queryId()) {
      return
    }
    handledId = id
    element.scrollIntoView({ block: 'center' })
    highlightedId.value = id
    clearTimeout(timer)
    timer = setTimeout(() => {
      highlightedId.value = null
    }, HIGHLIGHT_MS)
  }

  watch([isReady, isMounted, queryId], run, { immediate: true })
  onScopeDispose(() => {
    clearTimeout(timer)
  })

  return { highlightedId }
}

export default useHighlight
