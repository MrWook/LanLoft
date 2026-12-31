// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import useWakeLock from './useWakeLock'

const mountComposable = () => {
  let wakeLock!: ReturnType<typeof useWakeLock>
  const wrapper = mount(
    defineComponent({
      setup() {
        wakeLock = useWakeLock()
        return () => h('div')
      },
    }),
  )
  return { wrapper, wakeLock }
}

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useWakeLock', () => {
  const request = vi.fn()
  let sentinel: EventTarget & { release: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    sentinel = Object.assign(new EventTarget(), {
      release: vi.fn().mockResolvedValue(undefined),
    })
    request.mockReset().mockResolvedValue(sentinel)
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock')
    setVisibility('visible')
  })

  // the browser answers the next request only once the test grants the lock
  const pendRequest = () => {
    let grant!: (lock: typeof sentinel) => void
    request.mockReturnValue(
      // eslint-disable-next-line compat/compat
      new Promise((resolve) => {
        grant = resolve
      }),
    )
    return (lock: typeof sentinel) => {
      grant(lock)
    }
  }

  it('should request the screen wake lock on mount', async () => {
    const { wakeLock } = mountComposable()
    await flushPromises()

    expect(request).toHaveBeenCalledExactlyOnceWith('screen')
    expect(wakeLock.active.value).toBe(true)
  })

  it('should request again when the tab becomes visible', async () => {
    mountComposable()
    await flushPromises()

    // the browser drops the lock itself while the tab is hidden
    sentinel.dispatchEvent(new Event('release'))
    setVisibility('hidden')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)

    setVisibility('visible')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('should release on unmount', async () => {
    const { wrapper, wakeLock } = mountComposable()
    await flushPromises()

    wrapper.unmount()
    await flushPromises()

    expect(sentinel.release).toHaveBeenCalledOnce()
    expect(wakeLock.active.value).toBe(false)

    setVisibility('visible')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('should not request again while a request is pending', async () => {
    const grant = pendRequest()
    const { wakeLock } = mountComposable()

    // the tab shows again before the browser answered the request of the mount
    setVisibility('visible')
    grant(sentinel)
    await flushPromises()

    expect(request).toHaveBeenCalledOnce()
    expect(wakeLock.active.value).toBe(true)
  })

  it('should request again after a pending request was refused', async () => {
    request.mockRejectedValueOnce(new Error('NotAllowedError'))
    const { wakeLock } = mountComposable()
    await flushPromises()

    setVisibility('visible')
    await flushPromises()

    expect(request).toHaveBeenCalledTimes(2)
    expect(wakeLock.active.value).toBe(true)
  })

  it('should release a lock that arrives after unmount', async () => {
    const grant = pendRequest()
    const { wrapper, wakeLock } = mountComposable()

    wrapper.unmount()
    grant(sentinel)
    await flushPromises()

    expect(sentinel.release).toHaveBeenCalledOnce()
    expect(wakeLock.active.value).toBe(false)
  })

  it('should stay inactive without the API', async () => {
    Reflect.deleteProperty(navigator, 'wakeLock')

    const { wakeLock } = mountComposable()
    await flushPromises()

    expect(wakeLock.active.value).toBe(false)
  })

  it('should stay inactive when the request rejects', async () => {
    request.mockRejectedValue(new Error('NotAllowedError'))

    const { wakeLock } = mountComposable()
    await flushPromises()

    expect(wakeLock.active.value).toBe(false)
  })
})
