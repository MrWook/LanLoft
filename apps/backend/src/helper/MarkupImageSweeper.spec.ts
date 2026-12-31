import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkupImageSweeper, {
  MARKUP_IMAGE_SWEEP_INTERVAL_MS,
} from './MarkupImageSweeper'

const removeMarked = vi.fn<(cutoff: Date) => Promise<void>>()
const onError = vi.fn<(error: unknown) => void>()

const createSweeper = (now?: () => Date) =>
  new MarkupImageSweeper(removeMarked, onError, now)

describe('MarkupImageSweeper', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    removeMarked.mockReset().mockResolvedValue(undefined)
    onError.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('removes the images marked three days ago or earlier', async () => {
    await createSweeper(() => new Date('2026-12-29T12:00:00Z')).sweepNow()

    expect(removeMarked).toHaveBeenCalledExactlyOnceWith(
      new Date('2026-12-26T12:00:00Z'),
    )
  })

  it('sweeps again every hour until stopped', async () => {
    const sweeper = createSweeper()
    sweeper.start()

    await vi.advanceTimersByTimeAsync(MARKUP_IMAGE_SWEEP_INTERVAL_MS - 1)
    expect(removeMarked).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(removeMarked).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(MARKUP_IMAGE_SWEEP_INTERVAL_MS)
    expect(removeMarked).toHaveBeenCalledTimes(2)

    await sweeper.stop()
    await vi.advanceTimersByTimeAsync(MARKUP_IMAGE_SWEEP_INTERVAL_MS)
    expect(removeMarked).toHaveBeenCalledTimes(2)
  })

  it('reports a failure to onError and keeps going', async () => {
    const error = new Error('gone away')
    removeMarked.mockRejectedValueOnce(error)
    const sweeper = createSweeper()
    sweeper.start()

    await vi.advanceTimersByTimeAsync(MARKUP_IMAGE_SWEEP_INTERVAL_MS)
    expect(onError).toHaveBeenCalledExactlyOnceWith(error)
    await vi.advanceTimersByTimeAsync(MARKUP_IMAGE_SWEEP_INTERVAL_MS)
    expect(removeMarked).toHaveBeenCalledTimes(2)
    expect(onError).toHaveBeenCalledOnce()

    await sweeper.stop()
  })

  it('awaits a running sweep instead of starting a second one', async () => {
    let finish: () => void = () => undefined
    removeMarked.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const sweeper = createSweeper()

    const first = sweeper.sweepNow()
    const second = sweeper.sweepNow()
    const stopped = { isStopped: false }
    const stopping = sweeper.stop().then(() => {
      stopped.isStopped = true
    })
    await Promise.resolve()
    expect(stopped.isStopped).toBe(false)

    finish()
    await Promise.all([first, second, stopping])
    expect(removeMarked).toHaveBeenCalledOnce()
  })
})
