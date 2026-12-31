const LATEST_RELEASE_URL =
  'https://api.github.com/repos/MrWook/LanLoft/releases/latest'
const REQUEST_TIMEOUT_MS = 3000
// A success is cached for long, as releases are rare. A failure for a shorter time, so a short outage of GitHub is
// over soon, while an offline LAN doesn't wait for the timeout on every visit of the settings page.
const SUCCESS_TTL_MS = 6 * 60 * 60 * 1000
const FAILURE_TTL_MS = 60 * 60 * 1000

interface LatestReleaseOptions {
  fetch?: typeof fetch
  now?: () => number
  log: { info: (message: string) => void }
}

// Asks GitHub for the version of the latest release, so the admin page can tell about an update
class LatestRelease {
  private readonly fetchRelease: typeof fetch

  private readonly now: () => number

  private readonly log: LatestReleaseOptions['log']

  private cached: { version: string | null; expiresAt: number } | null = null

  // The request under way, so admins who open the settings at the same time ask GitHub once
  private pending: Promise<string | null> | null = null

  constructor({
    fetch: fetchRelease = fetch,
    now = Date.now,
    log,
  }: LatestReleaseOptions) {
    this.fetchRelease = fetchRelease
    this.now = now
    this.log = log
  }

  // The version without the leading v, null when it can't be found
  public async find(): Promise<string | null> {
    if (this.cached && this.now() < this.cached.expiresAt) {
      return this.cached.version
    }
    this.pending ??= this.refresh().finally(() => {
      this.pending = null
    })
    return this.pending
  }

  private async refresh(): Promise<string | null> {
    const version = await this.request()
    const ttl = version === null ? FAILURE_TTL_MS : SUCCESS_TTL_MS
    this.cached = { version, expiresAt: this.now() + ttl }
    return version
  }

  private async request(): Promise<string | null> {
    try {
      const response = await this.fetchRelease(LATEST_RELEASE_URL, {
        headers: { accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!response.ok) {
        throw new Error(`GitHub answered with ${response.status}`)
      }
      const { tag_name: tag } = (await response.json()) as {
        tag_name?: unknown
      }
      if (typeof tag !== 'string') {
        throw new Error('GitHub answered without a tag')
      }
      return tag.replace(/^v/, '')
    } catch (error) {
      // Logged once per failure window, as the cache keeps the next calls from asking again
      this.log.info(
        `Looking up the latest release failed: ${(error as Error).message}`,
      )
      return null
    }
  }
}

export default LatestRelease
