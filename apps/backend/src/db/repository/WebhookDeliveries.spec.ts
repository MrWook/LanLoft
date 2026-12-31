import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import SettingsTestRepository from '~/tests/db/repositories/SettingsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import type { WebhookEvent } from '../../services/webhooks/formatPayload'

const announcement: WebhookEvent = {
  kind: WebhookEventKind.ANNOUNCEMENT,
  text: 'Pizza is here',
  sentAt: new Date('2026-12-27T20:00:00.000Z'),
}

// On a database of its own, as it empties the webhooks and changes the party's name
describe('WebhookDeliveriesRepository', () => {
  let drizzleSetup: IsolatedDatabase
  let repository: WebhookDeliveriesTestRepository
  let webhooks: WebhooksTestRepository
  let settings: SettingsTestRepository
  let users: UsersTestRepository
  let permissionGroupId: number

  beforeAll(async () => {
    drizzleSetup = await createIsolatedDatabase()
    repository = new WebhookDeliveriesTestRepository(drizzleSetup.db)
    webhooks = new WebhooksTestRepository(drizzleSetup.db)
    settings = new SettingsTestRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await repository.deleteAll()
    await webhooks.deleteAll()
    await settings.deleteEntry('name')
    await settings.seedEntry({ name: 'name', value: 'LanLoft 2026' })
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('enqueues one delivery per active webhook with the event, in every format', async () => {
    const discord = await webhooks.seedEntry({
      format: WebhookFormat.DISCORD,
      events: 'announcement',
    })
    const json = await webhooks.seedEntry({
      format: WebhookFormat.JSON,
      events: 'announcement,tournamentFinished',
    })
    // without the event, and inactive
    await webhooks.seedEntry({ events: 'tournamentFinished' })
    await webhooks.seedEntry({ events: 'announcement', isActive: false })

    const total = await drizzleSetup.db.transaction(
      async (tx) => await repository.enqueue(tx, announcement, null),
    )

    expect(total).toBe(2)
    const rows = await repository.findAll()
    expect(rows.map(({ webhookId }) => webhookId)).toEqual([
      discord.id,
      json.id,
    ])
    expect(rows[0]).toMatchObject({
      event: WebhookEventKind.ANNOUNCEMENT,
      attempts: 0,
      rateLimits: 0,
      lastError: null,
    })
    expect(rows[0].payload).toBe(rows[1].payload)
    const bodies = JSON.parse(rows[0].payload) as Record<WebhookFormat, string>
    expect(JSON.parse(bodies.discord) as unknown).toMatchObject({
      content: 'New announcement at LanLoft 2026',
    })
    expect(JSON.parse(bodies.json) as unknown).toMatchObject({
      event: 'announcement',
      party: 'LanLoft 2026',
      data: { text: 'Pizza is here' },
    })
    expect(rows[1].nextAttemptAt.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('enqueues nothing without a webhook for the event', async () => {
    await webhooks.seedEntry({ events: 'tournamentFinished' })

    expect(await repository.enqueue(drizzleSetup.db, announcement, null)).toBe(
      0,
    )
    expect(await repository.findAll()).toEqual([])
  })

  // The party simulation acts as its simulated users, so what it announces or finishes stays inside LanLoft
  it('enqueues nothing for an event a simulated user caused', async () => {
    const webhook = await webhooks.seedEntry({ events: 'announcement' })
    const simulated = await users.seedEntry({
      permissionGroupId,
      isSimulated: true,
    })
    const organizer = await users.seedEntry({ permissionGroupId })

    expect(
      await repository.enqueue(drizzleSetup.db, announcement, simulated.id),
    ).toBe(0)
    expect(await repository.findAll()).toEqual([])

    expect(
      await repository.enqueue(drizzleSetup.db, announcement, organizer.id),
    ).toBe(1)
    expect(
      (await repository.findAll()).map(({ webhookId }) => webhookId),
    ).toEqual([webhook.id])
  })

  it('finds the oldest due delivery with attempts left of an active webhook', async () => {
    const webhook = await webhooks.seedEntry()
    const inactive = await webhooks.seedEntry({ isActive: false })
    const now = new Date('2026-12-27T20:10:00.000Z')
    await repository.seedEntry({
      webhookId: webhook.id,
      nextAttemptAt: new Date('2026-12-27T20:11:00.000Z'),
    })
    await repository.seedEntry({
      webhookId: webhook.id,
      attempts: 4,
      nextAttemptAt: new Date('2026-12-27T19:00:00.000Z'),
    })
    await repository.seedEntry({
      webhookId: inactive.id,
      nextAttemptAt: new Date('2026-12-27T19:00:00.000Z'),
    })
    const due = await repository.seedEntry({
      webhookId: webhook.id,
      attempts: 1,
      rateLimits: 2,
      nextAttemptAt: new Date('2026-12-27T20:05:00.000Z'),
    })
    await repository.seedEntry({
      webhookId: webhook.id,
      nextAttemptAt: new Date('2026-12-27T20:06:00.000Z'),
    })

    expect(await repository.findOldestDue(now)).toEqual({
      id: due.id,
      url: webhook.url,
      payload: '{"content":"Pizza is here"}',
      attempts: 1,
      rateLimits: 2,
    })
    expect(
      await repository.findOldestDue(new Date('2026-12-27T20:00:00.000Z')),
    ).toBeNull()
  })

  // A delivery waiting for its retry while the admin switches the webhook to another format or address
  it('finds a due delivery in the format and at the address the webhook has now', async () => {
    const webhook = await webhooks.seedEntry({
      format: WebhookFormat.DISCORD,
      events: 'announcement',
    })
    await drizzleSetup.db.transaction(
      async (tx) => await repository.enqueue(tx, announcement, null),
    )
    const now = new Date(Date.now() + 1000)
    expect(
      JSON.parse(
        (await repository.findOldestDue(now))?.payload ?? '',
      ) as unknown,
    ).toMatchObject({ content: 'New announcement at LanLoft 2026' })

    await webhooks.update(webhook.id, {
      name: webhook.name,
      url: 'https://example.com/hook',
      format: WebhookFormat.JSON,
      events: [WebhookEventKind.ANNOUNCEMENT],
      isActive: true,
    })

    const due = await repository.findOldestDue(now)
    expect(due?.url).toBe('https://example.com/hook')
    expect(JSON.parse(due?.payload ?? '') as unknown).toMatchObject({
      event: 'announcement',
      data: { text: 'Pizza is here' },
    })
  })

  it('sends a payload without a body for the format as it is stored', async () => {
    const webhook = await webhooks.seedEntry({ format: WebhookFormat.JSON })
    await repository.seedEntry({
      webhookId: webhook.id,
      payload: '{"content":"Pizza is here"}',
    })

    expect(
      (await repository.findOldestDue(new Date('2026-12-27T20:00:00.000Z')))
        ?.payload,
    ).toBe('{"content":"Pizza is here"}')
  })

  it('reschedules and removes a delivery', async () => {
    const webhook = await webhooks.seedEntry()
    const { id } = await repository.seedEntry({ webhookId: webhook.id })

    await repository.reschedule(id, {
      attempts: 2,
      rateLimits: 1,
      nextAttemptAt: new Date('2026-12-27T20:30:00.000Z'),
      lastError: 'x'.repeat(300),
    })

    expect(await repository.findAll()).toMatchObject([
      {
        id,
        attempts: 2,
        rateLimits: 1,
        nextAttemptAt: new Date('2026-12-27T20:30:00.000Z'),
        lastError: 'x'.repeat(255),
      },
    ])

    await repository.remove(id)

    expect(await repository.findAll()).toEqual([])
  })

  it('lists and clears only the failed deliveries of the webhook', async () => {
    const webhook = await webhooks.seedEntry()
    const other = await webhooks.seedEntry()
    const failed = await repository.seedEntry({
      webhookId: webhook.id,
      event: WebhookEventKind.TOURNAMENT_FINISHED,
      attempts: 4,
      lastError: 'HTTP 500',
    })
    const pending = await repository.seedEntry({
      webhookId: webhook.id,
      attempts: 2,
    })
    const otherFailed = await repository.seedEntry({
      webhookId: other.id,
      attempts: 4,
      lastError: 'HTTP 404',
    })

    expect(await repository.listFailed(webhook.id)).toEqual([
      {
        id: failed.id,
        event: WebhookEventKind.TOURNAMENT_FINISHED,
        lastError: 'HTTP 500',
        createdAt: '2026-12-27T20:00:00.000Z',
      },
    ])

    await repository.clearFailed(webhook.id)

    expect((await repository.findAll()).map(({ id }) => id)).toEqual([
      pending.id,
      otherFailed.id,
    ])
  })
})
