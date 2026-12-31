import type { DiskSpace } from '../services/storage/storageUsage'
import { isStorageLow } from '../services/storage/storageUsage'

export const STORAGE_WATCH_INTERVAL_MS = 600_000

// The free space has to climb this far above the threshold before a new drop alerts again, so a disk that hovers around
// the threshold (uploads and temporary files moving it across) doesn't alert the admins at every crossing.
export const STORAGE_RECOVERY_MARGIN = 1024 ** 3

// The row of serverSecrets that holds when the last alert went out; it is removed once the disk recovered
export const STORAGE_LOW_ALERTED_NAME = 'storageLowAlertedAt'

interface StorageWatcherOptions {
  readDisk: () => Promise<DiskSpace>
  // Resolves true once the admins were told, so a lost notification is tried again at the next tick
  notifyLow: (disk: DiskSpace) => Promise<boolean>
  // Whether an alert went out since the disk was last fine, kept in the database so a restart neither repeats an alert
  // nor swallows one the process before never sent
  loadAlerted: () => Promise<boolean>
  saveAlerted: (isAlerted: boolean) => Promise<void>
  onError: (error: unknown) => void
  intervalMs?: number
}

const isStorageRecovered = ({ free, total }: DiskSpace): boolean =>
  !isStorageLow(free - STORAGE_RECOVERY_MARGIN, total)

export default class StorageWatcher {
  private intervalId: NodeJS.Timeout | null = null

  private checking?: Promise<void>

  // null until the first tick reads it from the database
  private isAlerted: boolean | null = null

  // False while the database holds another state than isAlerted, after a save that failed. The memory keeps what really
  // happened (an alert went out, or the disk recovered), so a failing database never repeats the alert at every tick,
  // and the next tick saves it again, so a restart neither repeats the alert nor swallows the next one.
  private isSaved = true

  constructor(private readonly options: StorageWatcherOptions) {}

  private async readAlerted(): Promise<boolean> {
    if (this.isAlerted !== null) {
      return this.isAlerted
    }
    const isAlerted = await this.options.loadAlerted()
    this.isAlerted = isAlerted
    return isAlerted
  }

  private async changeAlerted(isAlerted: boolean) {
    this.isAlerted = isAlerted
    this.isSaved = false
    await this.options.saveAlerted(isAlerted)
    this.isSaved = true
  }

  private async check() {
    try {
      if (!this.isSaved && this.isAlerted !== null) {
        await this.options.saveAlerted(this.isAlerted)
        this.isSaved = true
      }
      const disk = await this.options.readDisk()
      const isAlerted = await this.readAlerted()
      if (!isAlerted && isStorageLow(disk.free, disk.total)) {
        const isNotified = await this.options.notifyLow(disk)
        // stays "not alerted" after a lost notification, so the next tick tries again
        if (isNotified) {
          await this.changeAlerted(true)
        }
        return
      }
      if (isAlerted && isStorageRecovered(disk)) {
        await this.changeAlerted(false)
      }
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
