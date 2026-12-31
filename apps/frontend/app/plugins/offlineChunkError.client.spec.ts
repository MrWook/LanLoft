// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import offlineChunkError from './offlineChunkError.client'

const replace = vi.fn()

// Runs the plugin and returns what it registered for app:chunkError.
const setup = (isOnline: boolean) => {
  vi.stubGlobal('navigator', { onLine: isOnline })
  vi.stubGlobal('location', { replace })
  const hook = vi.fn<(name: string, handler: () => Promise<void>) => void>()
  void offlineChunkError(Object.assign(useNuxtApp(), { hook }))
  expect(hook).toHaveBeenCalledExactlyOnceWith(
    'app:chunkError',
    expect.any(Function),
  )
  const [, handler] = hook.mock.calls.at(0) ?? []
  return async () => {
    await handler?.()
  }
}

describe('offlineChunkError plugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    replace.mockReset()
  })

  it('should show the offline page when a chunk fails to load', async () => {
    const fail = setup(false)

    await fail()

    expect(replace).toHaveBeenCalledExactlyOnceWith('/offline.html')
  })

  // the worker served the page from its cache while the server is out of reach and the browser still says online
  it('should show the offline page when the page found out that it is offline', async () => {
    useState('online-state-probe-failed').value = true
    const fail = setup(true)

    await fail()

    expect(replace).toHaveBeenCalledExactlyOnceWith('/offline.html')
  })

  it('should leave a chunk that fails online to Nuxt', async () => {
    const fail = setup(true)

    await fail()

    expect(replace).not.toHaveBeenCalled()
  })
})
