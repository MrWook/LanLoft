import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import type { SearchPayload } from '@repo/shared/src/api/search/search.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useGlobalSearch, { SEARCH_DEBOUNCE_MS } from './useGlobalSearch'

vi.mock('~/composables/utils/useApiCall')

const payload = (title: string): SearchPayload => ({
  groups: [
    {
      kind: 'faq',
      hits: [{ kind: 'faq', id: '1', title, excerpt: null, path: '/faq' }],
    },
  ],
})

describe('useGlobalSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(useApiCall).mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const setup = () => {
    const scope = effectScope()
    const search = scope.run(() => useGlobalSearch())!
    return { search, scope }
  }

  it('should send one request for the last text typed within the debounce time', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload('wifi'))
    const { search } = setup()

    search.text.value = 'w'
    await nextTick()
    search.text.value = 'wi'
    await nextTick()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1)
    expect(useApiCall).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect(useApiCall).toHaveBeenCalledWith('/search', {
      query: { q: 'wifi', language: 'de' },
    })
    expect(search.groups.value).toEqual(payload('wifi').groups)
    expect(search.isLoading.value).toBe(false)
  })

  it('should ignore the answer for an older text that arrives last', async () => {
    const answers: Record<string, (value: SearchPayload) => void> = {}
    vi.mocked(useApiCall).mockImplementation(
      (_url, options) =>
        new Promise((resolve) => {
          answers[(options.query as { q: string }).q] = resolve
        }),
    )
    const { search } = setup()

    search.text.value = 'wi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    answers.wifi(payload('wifi'))
    await vi.advanceTimersByTimeAsync(0)
    answers.wi(payload('wi'))
    await vi.advanceTimersByTimeAsync(0)

    expect(search.groups.value[0].hits[0].title).toBe('wifi')
    expect(search.isLoading.value).toBe(false)
  })

  it('should send no request for one character and empty the groups', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload('wifi'))
    const { search } = setup()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    vi.mocked(useApiCall).mockClear()

    search.text.value = ' w '
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    expect(useApiCall).not.toHaveBeenCalled()
    expect(search.groups.value).toEqual([])
  })

  it('should drop an answer that arrives after the text got too short', async () => {
    let answer: (value: SearchPayload) => void = vi.fn()
    vi.mocked(useApiCall).mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve
        }),
    )
    const { search } = setup()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    search.text.value = ''
    await nextTick()
    answer(payload('wifi'))
    await vi.advanceTimersByTimeAsync(0)

    expect(search.groups.value).toEqual([])
    expect(search.isLoading.value).toBe(false)
  })

  it('should empty the groups when the field is cleared to null', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload('wifi'))
    const { search } = setup()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    search.text.value = null
    await nextTick()

    expect(search.groups.value).toEqual([])
    expect(search.isLoading.value).toBe(false)
  })

  it('should keep the groups when a request fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload('wifi'))
    const { search } = setup()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    search.text.value = 'wifi2'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    expect(search.groups.value).toEqual(payload('wifi').groups)
  })

  it('should ask again in the language switched to', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload('wifi'))
    const { locale } = useI18n()
    const { search } = setup()
    search.text.value = 'wifi'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    locale.value = 'en'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(useApiCall).toHaveBeenLastCalledWith('/search', {
      query: { q: 'wifi', language: 'en' },
    })
  })

  it('should ask nothing on a switch of the language without a text', async () => {
    const { locale } = useI18n()
    setup()

    locale.value = 'en'
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    expect(useApiCall).not.toHaveBeenCalled()
  })
})
