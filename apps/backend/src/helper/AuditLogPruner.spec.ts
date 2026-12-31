import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AuditLogPruner, { AUDIT_LOG_PRUNE_INTERVAL_MS } from './AuditLogPruner'

const deleteOlderThan = vi.fn<(cutoff: Date) => Promise<number>>()
const onError = vi.fn<(error: unknown) => void>()

const createPruner = (now?: () => Date) =>
  new AuditLogPruner({ deleteOlderThan }, onError, now)

describe('AuditLogPruner', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    deleteOlderThan.mockReset().mockResolvedValue(0)
    onError.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('deletes what is older than 365 days', async () => {
    await createPruner(() => new Date('2026-11-24T12:00:00Z')).pruneNow()

    expect(deleteOlderThan).toHaveBeenCalledExactlyOnceWith(
      new Date('2025-11-24T12:00:00Z'),
    )
  })

  it('prunes again after a day', async () => {
    const pruner = createPruner()
    pruner.start()

    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS - 1)
    expect(deleteOlderThan).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(deleteOlderThan).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)
    expect(deleteOlderThan).toHaveBeenCalledTimes(2)

    await pruner.stop()
    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)
    expect(deleteOlderThan).toHaveBeenCalledTimes(2)
  })

  it('moves the cutoff on with every tick', async () => {
    vi.setSystemTime(new Date('2026-11-24T12:00:00Z'))
    const pruner = createPruner()
    pruner.start()

    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)
    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)

    expect(deleteOlderThan).toHaveBeenNthCalledWith(
      1,
      new Date('2025-11-25T12:00:00Z'),
    )
    expect(deleteOlderThan).toHaveBeenNthCalledWith(
      2,
      new Date('2025-11-26T12:00:00Z'),
    )
    await pruner.stop()
  })

  it('reports a failure to onError and keeps going', async () => {
    const error = new Error('gone away')
    deleteOlderThan.mockRejectedValueOnce(error)
    const pruner = createPruner()
    pruner.start()

    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)
    expect(onError).toHaveBeenCalledExactlyOnceWith(error)
    await vi.advanceTimersByTimeAsync(AUDIT_LOG_PRUNE_INTERVAL_MS)
    expect(deleteOlderThan).toHaveBeenCalledTimes(2)
    expect(onError).toHaveBeenCalledTimes(1)

    await pruner.stop()
  })

  it('awaits a running prune instead of starting a second one', async () => {
    let finish: () => void = () => undefined
    deleteOlderThan.mockImplementation(
      () =>
        new Promise<number>((resolve) => {
          finish = () => {
            resolve(0)
          }
        }),
    )
    const pruner = createPruner()

    const first = pruner.pruneNow()
    const second = pruner.pruneNow()
    let stopped = false
    const stopping = pruner.stop().then(() => {
      stopped = true
    })
    await Promise.resolve()
    expect(stopped).toBe(false)

    finish()
    await Promise.all([first, second, stopping])
    expect(deleteOlderThan).toHaveBeenCalledTimes(1)
  })
})
