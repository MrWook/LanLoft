import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StorageWatcher, {
  STORAGE_RECOVERY_MARGIN,
  STORAGE_WATCH_INTERVAL_MS,
} from './StorageWatcher'
import type { DiskSpace } from '../services/storage/storageUsage'

const GIB = 1024 ** 3
const TOTAL = 100 * GIB
const roomy: DiskSpace = { free: 50 * GIB, total: TOTAL }
const low: DiskSpace = { free: 2 * GIB, total: TOTAL }
// The threshold of a 100 GiB disk is 10 GiB free
const justAbove: DiskSpace = { free: 10.5 * GIB, total: TOTAL }
const clearlyAbove: DiskSpace = {
  free: 10 * GIB + STORAGE_RECOVERY_MARGIN,
  total: TOTAL,
}

const readDisk = vi.fn<() => Promise<DiskSpace>>()
const notifyLow = vi.fn<(disk: DiskSpace) => Promise<boolean>>()
const onError = vi.fn<(error: unknown) => void>()
const loadAlerted = vi.fn<() => Promise<boolean>>()
const saveAlerted = vi.fn<(isAlerted: boolean) => Promise<void>>()

const createWatcher = () =>
  new StorageWatcher({ readDisk, notifyLow, loadAlerted, saveAlerted, onError })

describe('StorageWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    readDisk.mockReset().mockResolvedValue(roomy)
    notifyLow.mockReset().mockResolvedValue(true)
    onError.mockReset()
    loadAlerted.mockReset().mockResolvedValue(false)
    saveAlerted.mockReset().mockResolvedValue(undefined)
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

  it('does not notify on start while low when an alert is recorded', async () => {
    readDisk.mockResolvedValue(low)
    loadAlerted.mockResolvedValue(true)
    const watcher = createWatcher()

    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).not.toHaveBeenCalled()
    expect(loadAlerted).toHaveBeenCalledTimes(1)
  })

  it('notifies on start while low when no alert is recorded', async () => {
    readDisk.mockResolvedValue(low)
    const watcher = createWatcher()

    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledExactlyOnceWith(low)
    expect(saveAlerted).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('clears a recorded alert on start when the disk recovered', async () => {
    loadAlerted.mockResolvedValue(true)
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()

    expect(saveAlerted.mock.calls).toEqual([[false], [true]])
    expect(notifyLow).toHaveBeenCalledExactlyOnceWith(low)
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

  it('does not notify again after a recovery just above the threshold', async () => {
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)
    await watcher.checkNow()
    readDisk.mockResolvedValue(justAbove)
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(1)
    expect(saveAlerted).not.toHaveBeenCalledWith(false)
  })

  it('notifies again after a recovery clearly above the threshold', async () => {
    const watcher = createWatcher()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)
    await watcher.checkNow()
    readDisk.mockResolvedValue(clearlyAbove)
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)

    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(2)
    expect(saveAlerted.mock.calls).toEqual([[true], [false], [true]])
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
    expect(saveAlerted).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('saves an alert again at the next tick when its save failed, without alerting again', async () => {
    readDisk.mockResolvedValue(low)
    const failure = new Error('database gone')
    saveAlerted.mockRejectedValueOnce(failure)
    const watcher = createWatcher()

    await watcher.checkNow()
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
    await watcher.checkNow()
    await watcher.checkNow()

    expect(notifyLow).toHaveBeenCalledTimes(1)
    expect(saveAlerted.mock.calls).toEqual([[true], [true]])
  })

  it('saves a recovery again at the next tick when its save failed', async () => {
    loadAlerted.mockResolvedValue(true)
    saveAlerted.mockRejectedValueOnce(new Error('database gone'))
    const watcher = createWatcher()

    await watcher.checkNow()
    await watcher.checkNow()
    readDisk.mockResolvedValue(low)
    await watcher.checkNow()

    expect(saveAlerted.mock.calls).toEqual([[false], [false], [true]])
    expect(notifyLow).toHaveBeenCalledExactlyOnceWith(low)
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
