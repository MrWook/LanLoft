import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StorageWatcher, { STORAGE_WATCH_INTERVAL_MS } from './StorageWatcher'
import type { DiskSpace } from '../services/storage/storageUsage'

const GIB = 1024 ** 3
const TOTAL = 100 * GIB
const roomy: DiskSpace = { free: 50 * GIB, total: TOTAL }
const low: DiskSpace = { free: 2 * GIB, total: TOTAL }

const readDisk = vi.fn<() => Promise<DiskSpace>>()
const notifyLow = vi.fn<(disk: DiskSpace) => Promise<boolean>>()
const onError = vi.fn<(error: unknown) => void>()

const createWatcher = () => new StorageWatcher({ readDisk, notifyLow, onError })

describe('StorageWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    readDisk.mockReset().mockResolvedValue(roomy)
    notifyLow.mockReset().mockResolvedValue(true)
    onError.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('notifies the admins when the space runs low', async () => {
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledExactlyOnceWith(low)
  })

  it('does not notify on start while low', async () => {
    readDisk.mockResolvedValue(low)
    const watcher = createWatcher()

    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).not.toHaveBeenCalled()
  })

  it('notifies once per drop', async () => {
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()
    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(1)
  })

  it('notifies again after a recovery', async () => {
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)
    await watcher.checkNow()
    readDisk.mockResolvedValue(roomy)
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(2)
  })

  it('tries again at the next tick when the notification was lost', async () => {
    notifyLow.mockResolvedValueOnce(false)
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()
    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(2)
  })

  it('reports a failing read without throwing', async () => {
    const failure = new Error('statfs failed')
    readDisk.mockRejectedValue(failure)

    await createWatcher().checkNow()

    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
  })

  it('checks every 10 minutes until it is stopped', async () => {
    const watcher = createWatcher()
    watcher.start()

    await vi.advanceTimersByTimeAsync(STORAGE_WATCH_INTERVAL_MS - 1)
    expect(readDisk).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(readDisk).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(STORAGE_WATCH_INTERVAL_MS)
    expect(readDisk).toHaveBeenCalledTimes(2)

    await watcher.stop()
    await vi.advanceTimersByTimeAsync(STORAGE_WATCH_INTERVAL_MS)
    expect(readDisk).toHaveBeenCalledTimes(2)
  })
})
