// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import useHighlight, { HIGHLIGHT_MS } from './useHighlight'

const addItem = (id: string) => {
  const element = document.createElement('div')
  element.dataset.highlightId = id
  document.body.append(element)
  return element
}

describe('useHighlight', () => {
  const scrollIntoView = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    scrollIntoView.mockClear()
    Element.prototype.scrollIntoView = scrollIntoView
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should do nothing without a highlight in the query', async () => {
    addItem('7')

    const { highlightedId } = useHighlight(ref(true))
    await flushPromises()

    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(highlightedId.value).toBeNull()
  })

  it('should scroll to the item and mark it once the page is ready', async () => {
    const element = addItem('7')
    useRoute().query.highlight = '7'
    const isReady = ref(false)

    const { highlightedId } = useHighlight(isReady)
    await flushPromises()
    expect(scrollIntoView).not.toHaveBeenCalled()

    isReady.value = true
    await flushPromises()

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
    expect(scrollIntoView.mock.contexts[0]).toBe(element)
    expect(highlightedId.value).toBe('7')
  })

  it('should not scroll again when the page becomes ready a second time', async () => {
    addItem('7')
    useRoute().query.highlight = '7'
    const isReady = ref(true)
    useHighlight(isReady)
    await flushPromises()

    // a live refresh flips it again
    isReady.value = false
    await nextTick()
    isReady.value = true
    await flushPromises()

    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('should ignore an id without an element', async () => {
    useRoute().query.highlight = '99'

    const { highlightedId } = useHighlight(ref(true))
    await flushPromises()

    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(highlightedId.value).toBeNull()
  })

  it('should take the mark away after three seconds', async () => {
    addItem('7')
    useRoute().query.highlight = '7'

    const { highlightedId } = useHighlight(ref(true))
    await flushPromises()
    vi.advanceTimersByTime(HIGHLIGHT_MS - 1)
    expect(highlightedId.value).toBe('7')

    vi.advanceTimersByTime(1)

    expect(highlightedId.value).toBeNull()
  })

  it('should scroll to the new item when the query changes', async () => {
    addItem('7')
    const second = addItem('8')
    const route = useRoute()
    route.query.highlight = '7'
    const { highlightedId } = useHighlight(ref(true))
    await flushPromises()

    route.query.highlight = '8'
    await flushPromises()

    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(scrollIntoView.mock.contexts[1]).toBe(second)
    expect(highlightedId.value).toBe('8')
  })

  it('should prefer the item that is on screen when a page renders two', async () => {
    addItem('7')
    const shown = addItem('7')
    shown.getClientRects = () => [new DOMRect()] as unknown as DOMRectList
    useRoute().query.highlight = '7'

    useHighlight(ref(true))
    await flushPromises()

    expect(scrollIntoView.mock.contexts[0]).toBe(shown)
  })
})
