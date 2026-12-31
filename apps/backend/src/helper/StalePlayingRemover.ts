import type PlayingService from '../services/Playing'

export const STALE_PLAYING_REMOVE_INTERVAL_MS = 60_000

// Deletes the playing records of the machines that stopped reporting, like GameSearchCloser does with the stale game
// searches; the service publishes the list once one went
export default class StalePlayingRemover {
  private intervalId: NodeJS.Timeout | null = null

  private removing?: Promise<void>

  constructor(
    private playingService: Pick<PlayingService, 'removeStale'>,
    private onError: (error: unknown) => void,
  ) {}

  private async remove() {
    try {
      await this.playingService.removeStale()
    } catch (error) {
      this.onError(error)
    }
  }

  // never rejects, a failure goes to onError; a removal that is still running is awaited instead
  // of started a second time
  public async removeNow() {
    this.removing ??= this.remove().finally(() => {
      this.removing = undefined
    })
    await this.removing
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.removeNow()
    }, STALE_PLAYING_REMOVE_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.removing
  }
}
