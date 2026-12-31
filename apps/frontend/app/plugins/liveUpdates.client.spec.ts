import { describe, expect, it, vi } from 'vitest'
import createLiveUpdates from '~/utils/createLiveUpdates'
import liveUpdates from './liveUpdates.client'

vi.mock('~/utils/createLiveUpdates', () => ({ default: vi.fn() }))

describe('liveUpdates plugin', () => {
  it('should provide one connection to the public api url and open it once the app is ready', () => {
    const connection = {
      isConnected: ref(false),
      connect: vi.fn(),
      subscribe: vi.fn(),
      onChat: vi.fn(),
      onReconnect: vi.fn(),
      onSessionEnded: vi.fn(),
      reconnect: vi.fn(),
      sendPresence: vi.fn(),
    }
    vi.mocked(createLiveUpdates).mockReturnValue(connection)

    const result = liveUpdates(useNuxtApp())

    expect(createLiveUpdates).toHaveBeenCalledExactlyOnceWith(
      'http://localhost:3000',
    )
    expect(result).toEqual({ provide: { liveUpdates: connection } })
    // the page rendered on the server subscribes while it hydrates, before the app is ready
    expect(connection.connect).not.toHaveBeenCalled()
    vi.mocked(onNuxtReady).mock.calls[0][0]()
    expect(connection.connect).toHaveBeenCalledOnce()
  })
})
