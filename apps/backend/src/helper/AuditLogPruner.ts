import type AuditLogRepository from '../db/repository/AuditLog'

export const AUDIT_LOG_RETENTION_DAYS = 365
export const AUDIT_LOG_PRUNE_INTERVAL_MS = 86_400_000

const DAY_MS = 86_400_000

export default class AuditLogPruner {
  private intervalId: NodeJS.Timeout | null = null

  private pruning?: Promise<void>

  constructor(
    private repository: Pick<AuditLogRepository, 'deleteOlderThan'>,
    private onError: (error: unknown) => void,
    private now: () => Date = () => new Date(),
  ) {}

  private async prune() {
    try {
      await this.repository.deleteOlderThan(
        new Date(this.now().getTime() - AUDIT_LOG_RETENTION_DAYS * DAY_MS),
      )
    } catch (error) {
      this.onError(error)
    }
  }

  // never rejects, a failure goes to onError; a prune that is still running is awaited instead
  // of started a second time
  public async pruneNow() {
    this.pruning ??= this.prune().finally(() => {
      this.pruning = undefined
    })
    await this.pruning
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.pruneNow()
    }, AUDIT_LOG_PRUNE_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.pruning
  }
}
