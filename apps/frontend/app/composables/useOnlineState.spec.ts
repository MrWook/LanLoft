// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { setLiveUpdatesConnected } from '~~/tests/utils/liveUpdates'
import useOnlineState, {
  PROBE_DELAY,
  PROBE_RETRY_DELAY,
  SOCKET_DOWN_DELAY,
} from './useOnlineState'

describe('useOnlineState', () => {
  let wrappers: VueWrapper[] = []
  let isBrowserOnline = true
  const fetchMock = vi.fn<typeof fetch>()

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
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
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
    vi.unstubAllGlobals()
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

  describe('a page that opened while the server is out of reach', () => {
    const waitForProbe = async () => {
      await vi.advanceTimersByTimeAsync(PROBE_DELAY)
    }

    it('should be offline when the socket never connects and the probe fails', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      setLiveUpdatesConnected(false)
      const { isOffline } = mountComposable()
      await vi.advanceTimersByTimeAsync(PROBE_DELAY - 1)
      expect(fetchMock).not.toHaveBeenCalled()
      expect(isOffline.value).toBe(false)

      await vi.advanceTimersByTimeAsync(1)

      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        'http://localhost:3000/api/types',
        expect.objectContaining({
          cache: 'no-store',
          signal: expect.any(AbortSignal) as AbortSignal,
        }),
      )
      expect(isOffline.value).toBe(true)
    })

    it('should probe again while the page is offline', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      setLiveUpdatesConnected(false)
      const { isOffline } = mountComposable()
      await waitForProbe()

      await vi.advanceTimersByTimeAsync(PROBE_RETRY_DELAY)
      expect(fetchMock).toHaveBeenCalledTimes(2)

      fetchMock.mockResolvedValue(new Response('{}'))
      await vi.advanceTimersByTimeAsync(PROBE_RETRY_DELAY)

      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(isOffline.value).toBe(false)
      expect(refreshNuxtData).toHaveBeenCalledOnce()
      await vi.advanceTimersByTimeAsync(PROBE_RETRY_DELAY * 2)
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    // a proxy without websocket support answers, the page polls instead
    it('should be online when the server answers with an error', async () => {
      fetchMock.mockResolvedValue(new Response('', { status: 500 }))
      setLiveUpdatesConnected(false)
      const { isOffline } = mountComposable()

      await waitForProbe()

      expect(fetchMock).toHaveBeenCalledOnce()
      expect(isOffline.value).toBe(false)
      await vi.advanceTimersByTimeAsync(PROBE_RETRY_DELAY * 2)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it('should be online and refresh once when the socket opens later', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      setLiveUpdatesConnected(false)
      const { isOffline } = mountComposable()
      await waitForProbe()
      expect(isOffline.value).toBe(true)

      setLiveUpdatesConnected(true)
      await nextTick()

      expect(isOffline.value).toBe(false)
      expect(refreshNuxtData).toHaveBeenCalledOnce()
      await vi.advanceTimersByTimeAsync(PROBE_RETRY_DELAY * 2)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it('should not probe when the socket connects first', async () => {
      setLiveUpdatesConnected(false)
      mountComposable()
      await vi.advanceTimersByTimeAsync(PROBE_DELAY - 1)
      setLiveUpdatesConnected(true)
      await nextTick()

      await vi.advanceTimersByTimeAsync(PROBE_DELAY * 4)

      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})
