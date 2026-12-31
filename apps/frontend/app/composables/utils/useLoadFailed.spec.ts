import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import useLoadFailed from './useLoadFailed'

describe('useLoadFailed', () => {
  it('should be false while the load is on its way', () => {
    const data = ref<string[] | null | undefined>(undefined)

    expect(useLoadFailed(data).value).toBe(false)
  })

  it('should be true when the first load failed', () => {
    const data = ref<string[] | null | undefined>(undefined)
    const isLoadFailed = useLoadFailed(data)

    data.value = null

    expect(isLoadFailed.value).toBe(true)
  })

  it('should be false for an empty list that arrived', () => {
    const data = ref<string[] | null | undefined>([])

    expect(useLoadFailed(data).value).toBe(false)
  })

  it('should turn false once a retry delivers data', () => {
    const data = ref<string[] | null | undefined>(null)
    const isLoadFailed = useLoadFailed(data)

    data.value = ['loaded']

    expect(isLoadFailed.value).toBe(false)
  })

  it('should stay false when a reload fails after data arrived', () => {
    const data = ref<string[] | null | undefined>(['loaded'])
    const isLoadFailed = useLoadFailed(data)

    data.value = null

    expect(isLoadFailed.value).toBe(false)
  })

  it('should stay false when a failure replaces the data within the same tick', () => {
    const data = ref<string[] | null | undefined>(undefined)
    const isLoadFailed = useLoadFailed(data)

    data.value = ['loaded']
    data.value = null

    expect(isLoadFailed.value).toBe(false)
  })
})
