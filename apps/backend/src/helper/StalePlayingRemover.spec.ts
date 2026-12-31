import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StalePlayingRemover, {
  STALE_PLAYING_REMOVE_INTERVAL_MS,
} from './StalePlayingRemover'

const removeStaleMock = vi.fn<() => Promise<number>>()
const onError = vi.fn<(error: unknown) => void>()

const createRemover = () =>
  new StalePlayingRemover({ removeStale: removeStaleMock }, onError)

describe('StalePlayingRemover', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    removeStaleMock.mockReset().mockResolvedValue(0)
    onError.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('should remove the stale machines now', async () => {
    await createRemover().removeNow()

    expect(removeStaleMock).toHaveBeenCalledOnce()
  })

  it('should hand a failure to onError instead of rejecting', async () => {
    const error = new Error('Database error')
    removeStaleMock.mockRejectedValue(error)

    await createRemover().removeNow()

    expect(onError).toHaveBeenCalledExactlyOnceWith(error)
  })

  it('should not start a second removal while one is running', async () => {
    let finish: (removed: number) => void = () => undefined
    removeStaleMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const remover = createRemover()

    const first = remover.removeNow()
    const second = remover.removeNow()
    finish(0)
    await Promise.all([first, second])

    expect(removeStaleMock).toHaveBeenCalledOnce()
  })

  it('should remove the stale machines every interval until stopped', async () => {
    const remover = createRemover()

    remover.start()
    await vi.advanceTimersByTimeAsync(STALE_PLAYING_REMOVE_INTERVAL_MS * 2)
    expect(removeStaleMock).toHaveBeenCalledTimes(2)

    await remover.stop()
    await vi.advanceTimersByTimeAsync(STALE_PLAYING_REMOVE_INTERVAL_MS * 2)
    expect(removeStaleMock).toHaveBeenCalledTimes(2)
  })
})
