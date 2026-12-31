import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GameSearchCloser from './GameSearchCloser'

const closeStaleMock = vi.fn<(now: Date) => Promise<number>>()
const onClosed = vi.fn<() => void>()
const onError = vi.fn<(error: unknown) => void>()

const createCloser = (now?: () => Date) =>
  new GameSearchCloser(
    { closeStale: closeStaleMock },
    { onClosed, onError },
    now,
  )

describe('GameSearchCloser', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    closeStaleMock.mockReset().mockResolvedValue(0)
    onClosed.mockReset()
    onError.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  describe('closeNow', () => {
    it('should close the stale searches as of now', async () => {
      const now = new Date('2019-11-22T14:00:00+01:00')

      await createCloser(() => now).closeNow()

      expect(closeStaleMock).toHaveBeenCalledExactlyOnceWith(now)
    })

    it('should close the stale searches as of the current time by default', async () => {
      vi.setSystemTime(new Date('2019-11-22T14:00:00+01:00'))

      await createCloser().closeNow()

      expect(closeStaleMock).toHaveBeenCalledExactlyOnceWith(
        new Date('2019-11-22T14:00:00+01:00'),
      )
    })

    it('should report the closed searches once they are closed', async () => {
      // an expect inside a callback would only reach onError, so the order is recorded and checked afterwards
      const calls: string[] = []
      closeStaleMock.mockImplementation(async () => {
        await Promise.resolve()
        calls.push('closed')
        return 2
      })
      onClosed.mockImplementation(() => {
        calls.push('onClosed')
      })

      await createCloser().closeNow()

      expect(calls).toEqual(['closed', 'onClosed'])
      expect(onError).not.toHaveBeenCalled()
    })

    it('should not report when no search was closed', async () => {
      closeStaleMock.mockResolvedValue(0)

      await createCloser().closeNow()

      expect(onClosed).not.toHaveBeenCalled()
    })

    it('should pass a failure to onError instead of rejecting', async () => {
      const error = new Error('Database error')
      closeStaleMock.mockRejectedValue(error)

      await createCloser().closeNow()

      expect(onError).toHaveBeenCalledExactlyOnceWith(error)
      expect(onClosed).not.toHaveBeenCalled()
    })

    it('should not close twice at once', async () => {
      let resolveClose: (closed: number) => void = () => undefined
      closeStaleMock.mockReturnValue(
        new Promise<number>((resolve) => {
          resolveClose = resolve
        }),
      )
      const closer = createCloser()

      const first = closer.closeNow()
      const second = closer.closeNow()
      resolveClose(1)
      await Promise.all([first, second])

      expect(closeStaleMock).toHaveBeenCalledOnce()
      expect(onClosed).toHaveBeenCalledOnce()

      await closer.closeNow()
      expect(closeStaleMock).toHaveBeenCalledTimes(2)
    })
  })

  describe('start', () => {
    it('should close every minute', async () => {
      createCloser().start()
      expect(closeStaleMock).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(60_000)
      expect(closeStaleMock).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(60_000)
      expect(closeStaleMock).toHaveBeenCalledTimes(2)
    })

    it('should close as of the time of the tick', async () => {
      vi.setSystemTime(new Date('2019-11-22T14:00:00+01:00'))
      createCloser().start()

      await vi.advanceTimersByTimeAsync(60_000)

      expect(closeStaleMock).toHaveBeenCalledExactlyOnceWith(
        new Date('2019-11-22T14:01:00+01:00'),
      )
    })

    it('should not start a second interval', async () => {
      const closer = createCloser()

      closer.start()
      closer.start()
      await vi.advanceTimersByTimeAsync(60_000)

      expect(closeStaleMock).toHaveBeenCalledTimes(1)
    })

    it('should report the closed searches of a tick', async () => {
      closeStaleMock.mockResolvedValue(3)
      createCloser().start()

      await vi.advanceTimersByTimeAsync(60_000)

      expect(onClosed).toHaveBeenCalledOnce()
    })

    it('should keep closing after a failed close', async () => {
      const error = new Error('Database error')
      closeStaleMock.mockRejectedValueOnce(error).mockResolvedValue(0)
      createCloser().start()

      await vi.advanceTimersByTimeAsync(120_000)

      expect(onError).toHaveBeenCalledExactlyOnceWith(error)
      expect(closeStaleMock).toHaveBeenCalledTimes(2)
    })
  })

  describe('stop', () => {
    it('should stop closing', async () => {
      const closer = createCloser()
      closer.start()
      await vi.advanceTimersByTimeAsync(60_000)

      await closer.stop()
      await vi.advanceTimersByTimeAsync(120_000)

      expect(closeStaleMock).toHaveBeenCalledTimes(1)
    })

    it('should wait for a running close', async () => {
      let resolveClose: (closed: number) => void = () => undefined
      closeStaleMock.mockReturnValue(
        new Promise<number>((resolve) => {
          resolveClose = resolve
        }),
      )
      const closer = createCloser()
      closer.start()
      await vi.advanceTimersByTimeAsync(60_000)

      let isStopped = false
      const stopped = closer.stop().then(() => {
        isStopped = true
      })
      await vi.advanceTimersByTimeAsync(1)
      expect(isStopped).toBe(false)

      resolveClose(1)
      await stopped
      expect(isStopped).toBe(true)
      expect(onClosed).toHaveBeenCalledOnce()
    })

    it('should wait for a close started by closeNow', async () => {
      let resolveClose: (closed: number) => void = () => undefined
      closeStaleMock.mockReturnValue(
        new Promise<number>((resolve) => {
          resolveClose = resolve
        }),
      )
      const closer = createCloser()
      void closer.closeNow()

      let isStopped = false
      const stopped = closer.stop().then(() => {
        isStopped = true
      })
      await vi.advanceTimersByTimeAsync(1)
      expect(isStopped).toBe(false)

      resolveClose(0)
      await stopped
      expect(isStopped).toBe(true)
    })

    it('should resolve when it was never started', async () => {
      await expect(createCloser().stop()).resolves.toBeUndefined()
    })

    it('should allow starting again', async () => {
      const closer = createCloser()
      closer.start()
      await closer.stop()

      closer.start()
      await vi.advanceTimersByTimeAsync(60_000)

      expect(closeStaleMock).toHaveBeenCalledTimes(1)
    })
  })
})
