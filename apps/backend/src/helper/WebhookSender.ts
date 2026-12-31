import type { FastifyBaseLogger } from 'fastify'
import type WebhookDeliveriesRepository from '../db/repository/WebhookDeliveries'
import type { DueWebhookDelivery } from '../db/repository/WebhookDeliveries'
import { WEBHOOK_MAX_ATTEMPTS } from '../db/repository/Webhooks'
import { NotPublicAddressError } from '../services/webhooks/assertPublicAddress'
import ensureError from './ensureError'

// The deliveries finish within a minute or two of a wake, so a poll every 30 seconds only picks up a retry that came
// due or a delivery another backend stored
export const WEBHOOK_POLL_INTERVAL_MS = 30_000
const TIMEOUT_MS = 10_000
const MINUTE = 60_000
// The waits after the first, second and third failed attempt; the fourth is the last
const BACKOFF_MS: readonly number[] = [MINUTE, 5 * MINUTE, 15 * MINUTE]
// A receiver that keeps answering 429 is given this many waits for free, then each 429 counts as an attempt
const MAX_RATE_LIMITS = 3
// The longest wait a 429 may ask for. A longer or endless one would park the delivery or, beyond the range of a date,
// fail its reschedule and leave it the oldest due one, which would hold up every other delivery.
const MAX_RETRY_AFTER_MS = 15 * MINUTE
const CREDENTIALS_ERROR = 'The URL holds a user name or password'

export type WebhookDeliveryStore = Pick<
  WebhookDeliveriesRepository,
  'findOldestDue' | 'remove' | 'reschedule'
>

// What a single request came to, for the test of the admin area
export type WebhookSendResult =
  | { kind: 'answered'; status: number }
  | { kind: 'failed'; error: string }
  | { kind: 'refused' }

// A request with what the sender needs beyond the result: the wait a 429 asks for and why an address was refused
type RequestOutcome =
  | { kind: 'answered'; status: number; retryAfterMs: number | null }
  | { kind: 'failed'; error: string }
  | { kind: 'refused'; error: string }

// The part of a fetch the sender uses, which both the fetch of Node and undici's satisfy
export type WebhookFetch = (
  url: string,
  init: {
    method: 'POST'
    headers: Record<string, string>
    body: string
    redirect: 'manual'
    signal: AbortSignal
  },
) => Promise<{
  readonly status: number
  readonly headers: { get: (name: string) => string | null }
  readonly body: { cancel: () => Promise<void> } | null
  text: () => Promise<string>
}>

type WebhookResponse = Awaited<ReturnType<WebhookFetch>>

interface WebhookSenderOptions {
  deliveries: WebhookDeliveryStore
  // Rejects with a NotPublicAddressError when the socket would connect to an address in a private network
  fetch: WebhookFetch
  // Rejects with a NotPublicAddressError when the host resolves into a private network
  assertPublic: (host: string) => Promise<void>
  now?: () => Date
  // True while nothing may be sent, read before each delivery: a restore imports the backup's deliveries and deletes
  // the ones on their way only after the dump, so the poll must not send them in between
  isPaused?: () => boolean
  log: Pick<FastifyBaseLogger, 'warn' | 'error'>
}

// The wait of a retry_after or Retry-After in seconds, null when it is no wait the sender takes: negative, not finite or
// longer than MAX_RETRY_AFTER_MS
const toRetryAfterMs = (seconds: number): number | null => {
  const ms = Math.ceil(seconds * 1000)
  return Number.isFinite(ms) && ms >= 0 && ms <= MAX_RETRY_AFTER_MS ? ms : null
}

// The seconds of Discord's retry_after in the body, or else of the Retry-After header; null when neither holds a wait
// the sender takes, so the 429 counts as an attempt
const readRetryAfterMs = async (
  response: WebhookResponse,
): Promise<number | null> => {
  const text = await response.text()
  try {
    const body: unknown = JSON.parse(text)
    if (
      typeof body === 'object' &&
      body !== null &&
      'retry_after' in body &&
      typeof body.retry_after === 'number'
    ) {
      return toRetryAfterMs(body.retry_after)
    }
  } catch {
    // a body that is no JSON leaves the header
  }
  const header = response.headers.get('retry-after')
  return header === null ? null : toRetryAfterMs(Number(header))
}

// undici reports a refused connection as "fetch failed" and keeps the reason in the cause. The URL is a secret (its
// path holds the token of a Discord webhook), and an error may quote it, so it never reaches the stored lastError or
// the answer of the test.
const describeFailure = (error: Error, url: string): string => {
  const message =
    error.cause instanceof Error
      ? `${error.message}: ${error.cause.message}`
      : error.message
  // the URL as stored and as fetch normalizes it
  return message
    .replaceAll(new URL(url).href, '<webhook URL>')
    .replaceAll(url, '<webhook URL>')
}

// Sends the stored deliveries one request at a time, the oldest due first, and retries a failure with a backoff. A
// delivery that succeeded is deleted; one that used all its attempts stays with its last error, for the admin area.
export default class WebhookSender {
  private interval: NodeJS.Timeout | null = null

  private isStarted = false

  // set by stop(), so a run leaves its backlog after the delivery in flight instead of holding up the shutdown; runNow
  // of a sender that never started, as the specs call it, still sends everything due
  private isStopped = false

  private running?: Promise<void>

  // a wake during a run makes the run look once more, so a delivery stored meanwhile isn't left to the poll
  private isWokenDuringRun = false

  constructor(private readonly options: WebhookSenderOptions) {}

  private now() {
    return (this.options.now ?? (() => new Date()))()
  }

  private isPaused() {
    return this.options.isPaused?.() ?? false
  }

  // One POST of the body, without following a redirect, given up after 10 seconds
  private async request(url: string, body: string): Promise<RequestOutcome> {
    const { hostname, username, password } = new URL(url)
    // fetch refuses such a URL and quotes it with the password in its error; the check of the admin area refuses it too
    if (username !== '' || password !== '') {
      return { kind: 'failed', error: CREDENTIALS_ERROR }
    }
    try {
      await this.options.assertPublic(hostname)
    } catch (error) {
      if (error instanceof NotPublicAddressError) {
        return { kind: 'refused', error: error.message }
      }
      return { kind: 'failed', error: describeFailure(ensureError(error), url) }
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      controller.abort()
    }, TIMEOUT_MS)
    try {
      const response = await this.options.fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        redirect: 'manual',
        signal: controller.signal,
      })
      if (response.status === 429) {
        const retryAfterMs = await readRetryAfterMs(response)
        return { kind: 'answered', status: response.status, retryAfterMs }
      }
      // the body is of no use, cancelling it frees the connection
      await response.body?.cancel()
      return { kind: 'answered', status: response.status, retryAfterMs: null }
    } catch (error) {
      if (controller.signal.aborted) {
        return { kind: 'failed', error: 'No answer within 10 seconds' }
      }
      // the name resolved to a private address when the socket connected, after the check above had passed it
      if (error instanceof NotPublicAddressError) {
        return { kind: 'refused', error: error.message }
      }
      return { kind: 'failed', error: describeFailure(ensureError(error), url) }
    } finally {
      clearTimeout(timer)
    }
  }

  // A single request, as the test of the admin area makes it: neither stored nor retried
  public async send(url: string, body: string): Promise<WebhookSendResult> {
    const outcome = await this.request(url, body)
    switch (outcome.kind) {
      case 'answered':
        return { kind: 'answered', status: outcome.status }
      case 'failed':
        return { kind: 'failed', error: outcome.error }
      case 'refused':
        return { kind: 'refused' }
      default: {
        const unknownKind: never = outcome
        throw new Error(`Unhandled outcome ${JSON.stringify(unknownKind)}`)
      }
    }
  }

  // Sends the delivery and stores what came of it
  private async deliver(delivery: Readonly<DueWebhookDelivery>): Promise<void> {
    const { deliveries, log } = this.options
    const outcome = await this.request(delivery.url, delivery.payload)
    const now = this.now()
    if (outcome.kind === 'answered') {
      if (outcome.status >= 200 && outcome.status < 300) {
        await deliveries.remove(delivery.id)
        return
      }
      if (
        outcome.status === 429 &&
        outcome.retryAfterMs !== null &&
        delivery.rateLimits < MAX_RATE_LIMITS
      ) {
        await deliveries.reschedule(delivery.id, {
          attempts: delivery.attempts,
          rateLimits: delivery.rateLimits + 1,
          nextAttemptAt: new Date(now.getTime() + outcome.retryAfterMs),
          lastError: 'HTTP 429',
        })
        return
      }
    }
    const lastError =
      outcome.kind === 'answered' ? `HTTP ${outcome.status}` : outcome.error
    const attempts = delivery.attempts + 1
    const wait = BACKOFF_MS.at(attempts - 1) ?? 0
    await deliveries.reschedule(delivery.id, {
      attempts,
      rateLimits: delivery.rateLimits,
      nextAttemptAt: new Date(now.getTime() + wait),
      lastError,
    })
    if (attempts >= WEBHOOK_MAX_ATTEMPTS) {
      log.warn(
        { deliveryId: delivery.id, lastError },
        'A webhook delivery failed for good',
      )
    }
  }

  // Sends every delivery that is due, one after another; never rejects, a failure of the database is logged
  public async runNow(): Promise<void> {
    try {
      // a stop or a pause during the run is read anew before each delivery
      while (!this.isStopped && !this.isPaused()) {
        const due = await this.options.deliveries.findOldestDue(this.now())
        if (due === null) {
          return
        }
        await this.deliver(due)
      }
    } catch (error) {
      this.options.log.error({ err: error }, 'Sending the webhooks failed')
    }
  }

  // a run that is still going is asked to look once more instead of a second one starting beside it
  private async tick(): Promise<void> {
    if (this.running) {
      this.isWokenDuringRun = true
      await this.running
      return
    }
    this.running = (async () => {
      do {
        this.isWokenDuringRun = false
        await this.runNow()
        // a wake during the run sets the flag again, which the narrowing above cannot know across the await
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      } while (this.isWokenDuringRun && this.isStarted)
    })().finally(() => {
      this.running = undefined
    })
    await this.running
  }

  // Sends what is due at once, the deliveries left from before a restart too, then polls
  public start(): void {
    if (this.isStarted) {
      return
    }
    this.isStarted = true
    this.isStopped = false
    void this.tick()
    this.interval = setInterval(() => {
      void this.tick()
    }, WEBHOOK_POLL_INTERVAL_MS)
    this.interval.unref()
  }

  // Called after a trigger stored deliveries; does nothing before the start, the poll of a started sender takes them
  public wake(): void {
    if (!this.isStarted) {
      return
    }
    void this.tick()
  }

  public isIdle(): boolean {
    return this.running === undefined
  }

  public async stop(): Promise<void> {
    this.isStarted = false
    this.isStopped = true
    if (this.interval !== null) {
      clearInterval(this.interval)
      this.interval = null
    }
    await this.running
  }
}
