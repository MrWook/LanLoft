// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { setLiveUpdatesConnected } from '~~/tests/utils/liveUpdates'
import useOfflineSince from './useOfflineSince'

const mountComposable = (initial: string[] | null | undefined) => {
  const data = ref(initial)
  let since!: ReturnType<typeof useOfflineSince>
  mount(
    defineComponent({
      setup() {
        since = useOfflineSince(data)
        return () => h('div')
      },
    }),
  )
  return { data, since }
}

describe('useOfflineSince', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should be null while the data arrives', () => {
    const { since } = mountComposable(['loaded'])

    expect(since.value).toBeNull()
  })

  it('should tell when the request failed without live updates', async () => {
    const { data, since } = mountComposable(['loaded'])

    data.value = null
    await nextTick()

    expect(since.value).toEqual(new Date('2019-11-22T13:00:00.000Z'))
  })

  it('should keep the first time while the requests keep failing', async () => {
    const { data, since } = mountComposable(null)

    vi.setSystemTime(new Date('2019-11-22T13:05:00.000Z'))
    data.value = null
    await nextTick()

    expect(since.value).toEqual(new Date('2019-11-22T13:00:00.000Z'))
  })

  it('should turn null once a request succeeds again', async () => {
    const { data, since } = mountComposable(null)

    data.value = []
    await nextTick()

    expect(since.value).toBeNull()
  })

  it('should not count a failed request while the live updates are up', async () => {
    setLiveUpdatesConnected(true)
    const { data, since } = mountComposable(['loaded'])

    data.value = null
    await nextTick()

    expect(since.value).toBeNull()
  })

  it('should turn null once the live updates are back', async () => {
    const { since } = mountComposable(null)
    expect(since.value).not.toBeNull()

    setLiveUpdatesConnected(true)
    await nextTick()

    expect(since.value).toBeNull()
  })

  it('should not count the missing live updates while the requests succeed', () => {
    const { since } = mountComposable([])

    expect(since.value).toBeNull()
  })
})
