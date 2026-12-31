// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import offlineChunkError from './offlineChunkError.client'

const replace = vi.fn()

// Runs the plugin and returns what it registered for app:chunkError.
const setup = (isOnline: boolean) => {
  vi.stubGlobal('navigator', { onLine: isOnline })
  vi.stubGlobal('location', { replace })
  const hook = vi.fn<(name: string, handler: () => void) => void>()
  void offlineChunkError(Object.assign(useNuxtApp(), { hook }))
  expect(hook).toHaveBeenCalledExactlyOnceWith(
    'app:chunkError',
    expect.any(Function),
  )
  const [, handler] = hook.mock.calls.at(0) ?? []
  return () => {
    handler?.()
  }
}

describe('offlineChunkError plugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    replace.mockReset()
  })

  it('should show the offline page when a chunk fails to load', () => {
    const fail = setup(false)

    fail()

    expect(replace).toHaveBeenCalledExactlyOnceWith('/offline.html')
  })

  it('should leave a chunk that fails online to Nuxt', () => {
    const fail = setup(true)

    fail()

    expect(replace).not.toHaveBeenCalled()
  })
})
