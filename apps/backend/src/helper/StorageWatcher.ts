import type { DiskSpace } from '../services/storage/storageUsage'
import { isStorageLow } from '../services/storage/storageUsage'

export const STORAGE_WATCH_INTERVAL_MS = 600_000

interface StorageWatcherOptions {
  readDisk: () => Promise<DiskSpace>
  // Resolves true once the admins were told, so a lost notification is tried again at the next tick
  notifyLow: (disk: DiskSpace) => Promise<boolean>
  onError: (error: unknown) => void
  intervalMs?: number
}

export default class StorageWatcher {
  private intervalId: NodeJS.Timeout | null = null

  private checking?: Promise<void>

  // null until the first tick, which takes the state without telling anybody, so a restart while low sends nothing new
  private isLow: boolean | null = null

  constructor(private readonly options: StorageWatcherOptions) {}

  private async check() {
    try {
      const disk = await this.options.readDisk()
      const isLow = isStorageLow(disk.free, disk.total)
      const wasLow = this.isLow
      if (wasLow === null) {
        this.isLow = isLow
        return
      }
      if (isLow && !wasLow) {
        const isNotified = await this.options.notifyLow(disk)
        // stays "not low" after a lost notification, so the next tick tries again
        this.isLow = isNotified
        return
      }
      this.isLow = isLow
    } catch (error) {
      this.options.onError(error)
    }
  }

  // never rejects, a failure goes to onError; a check that is still running is awaited instead of started a second time
  public async checkNow() {
    this.checking ??= this.check().finally(() => {
      this.checking = undefined
    })
    await this.checking
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.checkNow()
    }, this.options.intervalMs ?? STORAGE_WATCH_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.checking
  }
}
