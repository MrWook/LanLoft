const HOUR_MS = 3_600_000

// How long a pasted image no saved text names is kept: an editor that undoes the removal of an image and saves again,
// or a dialog whose upload is saved later, names it again within it. Three days outlast any edit and the party
// itself, so an image is gone soon after the party; an editor kept open longer loses an image it removed and brings
// back after that.
export const MARKUP_IMAGE_GRACE_MS = 72 * HOUR_MS

export const MARKUP_IMAGE_SWEEP_INTERVAL_MS = HOUR_MS

export default class MarkupImageSweeper {
  private intervalId: NodeJS.Timeout | null = null

  private sweeping?: Promise<void>

  constructor(
    private removeMarked: (cutoff: Date) => Promise<void>,
    private onError: (error: unknown) => void,
    private now: () => Date = () => new Date(),
  ) {}

  private async sweep() {
    try {
      await this.removeMarked(
        new Date(this.now().getTime() - MARKUP_IMAGE_GRACE_MS),
      )
    } catch (error) {
      this.onError(error)
    }
  }

  // Never rejects, a failure goes to onError; a sweep that is still running is awaited instead of started a second
  // time.
  public async sweepNow() {
    this.sweeping ??= this.sweep().finally(() => {
      this.sweeping = undefined
    })
    await this.sweeping
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.sweepNow()
    }, MARKUP_IMAGE_SWEEP_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.sweeping
  }
}
