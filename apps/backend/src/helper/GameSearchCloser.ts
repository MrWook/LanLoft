import type GameSearchRepository from '../db/repository/GameSearch'

export type ClosedSearch = Awaited<
  ReturnType<GameSearchRepository['closeStale']>
>[number]

export const GAME_SEARCH_CLOSE_INTERVAL_MS = 60_000

export default class GameSearchCloser {
  private intervalId: NodeJS.Timeout | null = null

  private closing?: Promise<void>

  constructor(
    private gameSearchRepository: Pick<GameSearchRepository, 'closeStale'>,
    private callbacks: {
      // called when a close set at least one search to done, with those searches; a rejection goes to onError
      onClosed: (closed: ClosedSearch[]) => void | Promise<void>
      onError: (error: unknown) => void
    },
    private now: () => Date = () => new Date(),
  ) {}

  private async close() {
    try {
      const closed = await this.gameSearchRepository.closeStale(this.now())
      if (closed.length > 0) {
        await this.callbacks.onClosed(closed)
      }
    } catch (error) {
      this.callbacks.onError(error)
    }
  }

  // never rejects, a failure goes to onError; a close that is still running is awaited instead
  // of started a second time
  public async closeNow() {
    this.closing ??= this.close().finally(() => {
      this.closing = undefined
    })
    await this.closing
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.closeNow()
    }, GAME_SEARCH_CLOSE_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.closing
  }
}
