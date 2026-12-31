// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { setLiveUpdatesConnected } from '~~/tests/utils/liveUpdates'
import useOnlineState, { SOCKET_DOWN_DELAY } from './useOnlineState'

describe('useOnlineState', () => {
  let wrappers: VueWrapper[] = []
  let isBrowserOnline = true

  const mountComposable = () => {
    let state!: ReturnType<typeof useOnlineState>
    const wrapper = mount(
      defineComponent({
        setup() {
          state = useOnlineState()
          return () => h('div')
        },
      }),
    )
    wrappers.push(wrapper)
    return state
  }
  const setBrowserOnline = async (value: boolean) => {
    isBrowserOnline = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers()
    isBrowserOnline = true
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(
      () => isBrowserOnline,
    )
    setLiveUpdatesConnected(true)
    document.head.innerHTML = ''
  })

  afterEach(() => {
    wrappers.forEach((wrapper) => {
      wrapper.unmount()
    })
    wrappers = []
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('should be online while the browser and the socket are', () => {
    const { isOffline } = mountComposable()

    expect(isOffline.value).toBe(false)
  })

  it('should be offline when the browser says so', async () => {
    const { isOffline } = mountComposable()

    await setBrowserOnline(false)

    expect(isOffline.value).toBe(true)
  })

  it('should be offline from the start when the browser is', () => {
    isBrowserOnline = false

    const { isOffline } = mountComposable()

    expect(isOffline.value).toBe(true)
  })

  it('should be offline when the socket is down', async () => {
    const { isOffline } = mountComposable()

    setLiveUpdatesConnected(false)
    await nextTick()
    expect(isOffline.value).toBe(false)
    vi.advanceTimersByTime(SOCKET_DOWN_DELAY)
    await nextTick()

    expect(isOffline.value).toBe(true)
  })

  it('should ignore a socket that never connected', async () => {
    setLiveUpdatesConnected(false)
    const { isOffline } = mountComposable()

    vi.advanceTimersByTime(SOCKET_DOWN_DELAY * 2)
    await nextTick()
    expect(isOffline.value).toBe(false)

    // the browser still decides
    await setBrowserOnline(false)
    expect(isOffline.value).toBe(true)
  })

  it('should count a socket that dropped after it connected', async () => {
    setLiveUpdatesConnected(false)
    const { isOffline } = mountComposable()
    setLiveUpdatesConnected(true)
    await nextTick()
    setLiveUpdatesConnected(false)
    await nextTick()
    vi.advanceTimersByTime(SOCKET_DOWN_DELAY)
    await nextTick()

    expect(isOffline.value).toBe(true)
  })

  it('should ignore a socket that is back before the delay', async () => {
    const { isOffline } = mountComposable()

    setLiveUpdatesConnected(false)
    await nextTick()
    vi.advanceTimersByTime(SOCKET_DOWN_DELAY - 1)
    setLiveUpdatesConnected(true)
    await nextTick()
    vi.advanceTimersByTime(SOCKET_DOWN_DELAY)
    await nextTick()

    expect(isOffline.value).toBe(false)
  })

  it('should refresh once when the connection returns', async () => {
    mountComposable()
    // a second user of the state, like the banner next to a button
    mountComposable()
    await setBrowserOnline(false)
    setLiveUpdatesConnected(false)
    await nextTick()
    vi.advanceTimersByTime(SOCKET_DOWN_DELAY)
    await nextTick()
    expect(refreshNuxtData).not.toHaveBeenCalled()

    await setBrowserOnline(true)
    // the socket is still down
    expect(refreshNuxtData).not.toHaveBeenCalled()
    setLiveUpdatesConnected(true)
    await nextTick()

    expect(refreshNuxtData).toHaveBeenCalledTimes(1)
  })

  it('should read the time of the render from the meta tag', () => {
    document.head.innerHTML =
      '<meta name="lanloft-rendered-at" content="2026-12-23T21:14:00.000Z">'

    const { renderedAt } = mountComposable()

    expect(renderedAt.value).toEqual(new Date('2026-12-23T21:14:00.000Z'))
  })

  it('should have no render time without the meta tag', () => {
    const { renderedAt } = mountComposable()

    expect(renderedAt.value).toBeNull()
  })
})
