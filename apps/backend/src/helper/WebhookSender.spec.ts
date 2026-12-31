import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type {
  DueWebhookDelivery,
  WebhookDeliveryRetry,
} from '../db/repository/WebhookDeliveries'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import { NotPublicAddressError } from '../services/webhooks/assertPublicAddress'
import WebhookSender, { type WebhookDeliveryStore } from './WebhookSender'

const URL_OF_HOOK = 'https://discord.com/api/webhooks/1/token'
const START = new Date('2026-12-27T20:00:00.000Z')
const MINUTE = 60_000

type StoredDelivery = DueWebhookDelivery & {
  nextAttemptAt: Date
  lastError: string | null
}

// The deliveries in memory, due as the repository finds them
const memoryStore = (rows: StoredDelivery[]) => {
  const store: WebhookDeliveryStore = {
    findOldestDue: async (now) => {
      const due = rows
        .filter(
          ({ attempts, nextAttemptAt }) =>
            attempts < 4 && nextAttemptAt.getTime() <= now.getTime(),
        )
        .sort((a, b) => a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime())
        .at(0)
      return due ? { ...due } : null
    },
    remove: async (id) => {
      rows.splice(
        rows.findIndex((row) => row.id === id),
        1,
      )
    },
    reschedule: async (id, retry: WebhookDeliveryRetry) => {
      const row = rows.find((entry) => entry.id === id)
      if (row) {
        Object.assign(row, retry)
      }
    },
  }
  return store
}

const delivery = (overrides: Partial<StoredDelivery> = {}): StoredDelivery => ({
  id: 1,
  url: URL_OF_HOOK,
  payload: '{"content":"Pizza is here"}',
  attempts: 0,
  rateLimits: 0,
  nextAttemptAt: START,
  lastError: null,
  ...overrides,
})

const setup = (
  rows: StoredDelivery[],
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>,
  assertPublic: (host: string) => Promise<void> = async () => undefined,
) => {
  const clock = { now: START }
  const log = { warn: vi.fn(), error: vi.fn() }
  const sender = new WebhookSender({
    deliveries: memoryStore(rows),
    fetch: fetchMock,
    assertPublic,
    now: () => clock.now,
    log,
  })
  return { sender, clock, log }
}

const answering = (status: number, body: string | null = null) =>
  vi.fn<typeof fetch>(async () => new Response(body, { status }))

describe('WebhookSender', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('deletes a delivery on success', async () => {
    const rows = [delivery()]
    const fetchMock = answering(204)
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows).toEqual([])
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      URL_OF_HOOK,
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"content":"Pizza is here"}',
        redirect: 'manual',
      }) as unknown,
    )
  })

  it('retries with backoff', async () => {
    const rows = [delivery()]
    const fetchMock = answering(500)
    const { sender, clock } = setup(rows, fetchMock)

    await sender.runNow()
    expect(rows[0]).toMatchObject({
      attempts: 1,
      nextAttemptAt: new Date(START.getTime() + MINUTE),
      lastError: 'HTTP 500',
    })

    // not due yet: nothing is sent
    await sender.runNow()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    clock.now = new Date(START.getTime() + MINUTE)
    await sender.runNow()
    expect(rows[0]).toMatchObject({
      attempts: 2,
      nextAttemptAt: new Date(START.getTime() + 6 * MINUTE),
    })

    clock.now = new Date(START.getTime() + 6 * MINUTE)
    await sender.runNow()
    expect(rows[0]).toMatchObject({
      attempts: 3,
      nextAttemptAt: new Date(START.getTime() + 21 * MINUTE),
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('keeps the last failure with lastError', async () => {
    const rows = [delivery({ attempts: 3 })]
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed', {
        cause: new Error('connect ECONNREFUSED 162.159.128.233:443'),
      })
    })
    const { sender, clock, log } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows).toEqual([
      expect.objectContaining({
        attempts: 4,
        lastError: 'fetch failed: connect ECONNREFUSED 162.159.128.233:443',
      }) as unknown,
    ])
    expect(log.warn).toHaveBeenCalledOnce()

    // it used all its attempts, so no later run sends it again
    clock.now = new Date(START.getTime() + 60 * MINUTE)
    await sender.runNow()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it("waits for Discord's retry_after on 429", async () => {
    const rows = [delivery()]
    const fetchMock = answering(429, '{"retry_after":2.5,"global":false}')
    const { sender, clock } = setup(rows, fetchMock)

    await sender.runNow()

    // no attempt is counted
    expect(rows[0]).toMatchObject({
      attempts: 0,
      rateLimits: 1,
      nextAttemptAt: new Date(START.getTime() + 2500),
    })

    // after 3 such waits a 429 counts as an attempt
    rows[0].rateLimits = 3
    clock.now = new Date(START.getTime() + 2500)
    await sender.runNow()

    expect(rows[0]).toMatchObject({
      attempts: 1,
      rateLimits: 3,
      lastError: 'HTTP 429',
      nextAttemptAt: new Date(START.getTime() + 2500 + MINUTE),
    })
  })

  it('waits up to 15 minutes for a 429', async () => {
    const rows = [delivery()]
    const fetchMock = answering(429, '{"retry_after":900}')
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows[0]).toMatchObject({
      attempts: 0,
      rateLimits: 1,
      nextAttemptAt: new Date(START.getTime() + 15 * MINUTE),
    })
  })

  it('counts a retry_after that is not finite as an attempt', async () => {
    const rows = [delivery()]
    const fetchMock = answering(429, '{"retry_after":1e308}')
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows[0]).toMatchObject({
      attempts: 1,
      rateLimits: 0,
      lastError: 'HTTP 429',
      nextAttemptAt: new Date(START.getTime() + MINUTE),
    })
  })

  it('counts a Retry-After longer than 15 minutes as an attempt', async () => {
    const rows = [delivery()]
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(null, {
          status: 429,
          headers: { 'retry-after': '901' },
        }),
    )
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows[0]).toMatchObject({
      attempts: 1,
      rateLimits: 0,
      lastError: 'HTTP 429',
      nextAttemptAt: new Date(START.getTime() + MINUTE),
    })
  })

  it('times out after 10 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const fetchMock = vi.fn<typeof fetch>(
      async (_url, init) =>
        await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted', 'AbortError'))
          })
        }),
    )
    const { sender } = setup([], fetchMock)

    const settled = vi.fn()
    const sending = sender.send(URL_OF_HOOK, '{}').then(settled)

    await vi.advanceTimersByTimeAsync(9_999)
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    await sending
    expect(settled).toHaveBeenCalledExactlyOnceWith({
      kind: 'failed',
      error: 'No answer within 10 seconds',
    })
  })

  it('does not follow a redirect', async () => {
    const rows = [delivery()]
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'http://192.168.1.1/' },
        }),
    )
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })
    expect(rows[0]).toMatchObject({ attempts: 1, lastError: 'HTTP 302' })
  })

  it('refuses a private address before the send, counting it as an attempt', async () => {
    const rows = [delivery()]
    const fetchMock = answering(204)
    const assertPublic = vi.fn(async () => {
      throw new NotPublicAddressError('discord.com')
    })
    const { sender } = setup(rows, fetchMock, assertPublic)

    await sender.runNow()

    expect(assertPublic).toHaveBeenCalledExactlyOnceWith('discord.com')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(rows[0]).toMatchObject({
      attempts: 1,
      lastError: 'discord.com resolves to an address that is not public',
    })
  })

  it('refuses an address the name resolves to only when the socket connects', async () => {
    const rows = [delivery()]
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new NotPublicAddressError('discord.com')
    })
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(rows[0]).toMatchObject({
      attempts: 1,
      lastError: 'discord.com resolves to an address that is not public',
    })
    expect(await sender.send(URL_OF_HOOK, '{}')).toEqual({ kind: 'refused' })
  })

  it('sends no URL with credentials and keeps them out of the error', async () => {
    const url = 'https://hook:s3cret@discord.com/api/webhooks/1/token'
    const rows = [delivery({ url })]
    const fetchMock = answering(204)
    const { sender } = setup(rows, fetchMock)

    await sender.runNow()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(rows[0]).toMatchObject({
      attempts: 1,
      lastError: 'The URL holds a user name or password',
    })
  })

  it('keeps the URL out of a failure that quotes it', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError(`Failed to parse URL from ${URL_OF_HOOK}`)
    })
    const { sender } = setup([], fetchMock)

    expect(await sender.send(URL_OF_HOOK, '{}')).toEqual({
      kind: 'failed',
      error: 'Failed to parse URL from <webhook URL>',
    })
  })

  it('answers a refused address of a test as refused', async () => {
    const fetchMock = answering(204)
    const { sender } = setup([], fetchMock, async () => {
      throw new NotPublicAddressError('lan.local')
    })

    expect(await sender.send('https://lan.local/hook', '{}')).toEqual({
      kind: 'refused',
    })
  })

  it('sends right after a wake once started', async () => {
    const rows: StoredDelivery[] = []
    const fetchMock = answering(204)
    const { sender } = setup(rows, fetchMock)
    sender.start()
    await vi.waitFor(() => {
      expect(sender.isIdle()).toBe(true)
    })

    rows.push(delivery())
    sender.wake()

    await vi.waitFor(() => {
      expect(rows).toEqual([])
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    await sender.stop()
  })

  it('leaves the backlog on a stop after the delivery in flight', async () => {
    const rows = [delivery({ id: 1 }), delivery({ id: 2 })]
    const answer = Promise.withResolvers<Response>()
    const fetchMock = vi.fn<typeof fetch>(async () => await answer.promise)
    const { sender } = setup(rows, fetchMock)
    sender.start()
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    const stopping = sender.stop()
    answer.resolve(new Response(null, { status: 204 }))
    await stopping

    // the first one went out and is gone, the second waits for the next start
    expect(rows).toEqual([expect.objectContaining({ id: 2 }) as unknown])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('sends the backlog on a start after a stop', async () => {
    const rows = [delivery({ id: 1 }), delivery({ id: 2 })]
    const answer = Promise.withResolvers<Response>()
    const fetchMock = vi.fn<typeof fetch>(async () => await answer.promise)
    const { sender } = setup(rows, fetchMock)
    sender.start()
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce()
    })
    const stopping = sender.stop()
    answer.resolve(new Response(null, { status: 204 }))
    await stopping

    sender.start()

    await vi.waitFor(() => {
      expect(rows).toEqual([])
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await sender.stop()
  })

  it('sends nothing while paused, and what is due once the pause ended', async () => {
    const rows = [delivery({ id: 1 }), delivery({ id: 2 })]
    const fetchMock = answering(204)
    const pause = { isPaused: true }
    const sender = new WebhookSender({
      deliveries: memoryStore(rows),
      fetch: fetchMock,
      assertPublic: async () => undefined,
      now: () => START,
      isPaused: () => pause.isPaused,
      log: { warn: vi.fn(), error: vi.fn() },
    })

    await sender.runNow()
    expect(fetchMock).not.toHaveBeenCalled()

    pause.isPaused = false
    await sender.runNow()

    expect(rows).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does nothing on a wake before it started', async () => {
    const rows = [delivery()]
    const fetchMock = answering(204)
    const { sender } = setup(rows, fetchMock)

    sender.wake()

    expect(sender.isIdle()).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // On a database of its own, as the repositories' specs empty the same tables
  describe('with the database', () => {
    let drizzleSetup: IsolatedDatabase
    let deliveries: WebhookDeliveriesTestRepository
    let webhooks: WebhooksTestRepository

    beforeAll(async () => {
      drizzleSetup = await createIsolatedDatabase()
      deliveries = new WebhookDeliveriesTestRepository(drizzleSetup.db)
      webhooks = new WebhooksTestRepository(drizzleSetup.db)
    }, ISOLATED_DATABASE_TIMEOUT)

    afterAll(async () => {
      await drizzleSetup.stop()
    })

    it('sends a delivery left from before a restart', async () => {
      const webhook = await webhooks.seedEntry({ url: URL_OF_HOOK })
      // stored by a backend that stopped before it sent it
      await deliveries.seedEntry({
        webhookId: webhook.id,
        payload: '{"content":"left over"}',
        nextAttemptAt: new Date('2026-12-27T19:00:00.000Z'),
      })
      const fetchMock = answering(204)
      const sender = new WebhookSender({
        deliveries,
        fetch: fetchMock,
        assertPublic: async () => undefined,
        now: () => START,
        log: { warn: vi.fn(), error: vi.fn() },
      })

      await sender.runNow()

      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        URL_OF_HOOK,
        expect.objectContaining({ body: '{"content":"left over"}' }) as unknown,
      )
      expect(await deliveries.findAll()).toEqual([])
    })

    it('keeps a wait under a second that a 429 asks for', async () => {
      await deliveries.deleteAll()
      const webhook = await webhooks.seedEntry({ url: URL_OF_HOOK })
      await deliveries.seedEntry({
        webhookId: webhook.id,
        nextAttemptAt: START,
      })
      const fetchMock = answering(429, '{"retry_after":0.4,"global":false}')
      const sender = new WebhookSender({
        deliveries,
        fetch: fetchMock,
        assertPublic: async () => undefined,
        now: () => START,
        log: { warn: vi.fn(), error: vi.fn() },
      })

      await sender.runNow()

      // cut to the second, the wait would be due at once and the run would send it again right away
      expect(fetchMock).toHaveBeenCalledOnce()
      expect(await deliveries.findAll()).toEqual([
        expect.objectContaining({
          attempts: 0,
          rateLimits: 1,
          nextAttemptAt: new Date(START.getTime() + 400),
        }) as unknown,
      ])
    })
  })
})
