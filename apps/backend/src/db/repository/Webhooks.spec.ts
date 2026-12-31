import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import { urlHintOf } from './Webhooks'

// On a database of its own, as it empties the webhooks and their deliveries
describe('WebhooksRepository', () => {
  let drizzleSetup: IsolatedDatabase
  let repository: WebhooksTestRepository
  let deliveries: WebhookDeliveriesTestRepository

  beforeAll(async () => {
    drizzleSetup = await createIsolatedDatabase()
    repository = new WebhooksTestRepository(drizzleSetup.db)
    deliveries = new WebhookDeliveriesTestRepository(drizzleSetup.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await deliveries.deleteAll()
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('creates a webhook and lists it without its url', async () => {
    const id = await repository.create({
      name: 'Discord',
      url: 'https://discord.com/api/webhooks/123/token-wxyz',
      format: WebhookFormat.DISCORD,
      // stored in the order of the enum, whatever order the body has
      events: [
        WebhookEventKind.TOURNAMENT_FINISHED,
        WebhookEventKind.ANNOUNCEMENT,
      ],
      isActive: true,
    })

    expect(await repository.list()).toEqual([
      {
        id,
        name: 'Discord',
        urlHint: 'https://discord.com/…wxyz',
        format: WebhookFormat.DISCORD,
        events: [
          WebhookEventKind.ANNOUNCEMENT,
          WebhookEventKind.TOURNAMENT_FINISHED,
        ],
        isActive: true,
        failedCount: 0,
      },
    ])
    expect(await repository.findTarget(id)).toEqual({
      url: 'https://discord.com/api/webhooks/123/token-wxyz',
      format: WebhookFormat.DISCORD,
    })
  })

  it('counts only the deliveries that used all their attempts', async () => {
    const { id } = await repository.seedEntry()
    await deliveries.seedEntry({ webhookId: id, attempts: 4, lastError: 'x' })
    await deliveries.seedEntry({ webhookId: id, attempts: 4, lastError: 'y' })
    await deliveries.seedEntry({ webhookId: id, attempts: 2 })

    expect(await repository.list()).toMatchObject([{ id, failedCount: 2 }])
  })

  it('keeps the url when the edit sends none', async () => {
    const { id, url } = await repository.seedEntry()

    const isUpdated = await repository.update(id, {
      name: 'Results',
      format: WebhookFormat.JSON,
      events: [WebhookEventKind.TOURNAMENT_FINISHED],
      isActive: false,
    })

    expect(isUpdated).toBe(true)
    expect(await repository.findRow(id)).toEqual({
      id,
      name: 'Results',
      url,
      format: WebhookFormat.JSON,
      events: 'tournamentFinished',
      isActive: false,
    })
  })

  it('changes the url when the edit sends one', async () => {
    const { id } = await repository.seedEntry()

    await repository.update(id, {
      name: 'Discord',
      url: 'https://example.com/hook',
      format: WebhookFormat.DISCORD,
      events: [],
      isActive: true,
    })

    expect(await repository.findTarget(id)).toEqual({
      url: 'https://example.com/hook',
      format: WebhookFormat.DISCORD,
    })
  })

  it('answers false for the edit or removal of an unknown webhook', async () => {
    expect(
      await repository.update(999_999, {
        name: 'x',
        format: WebhookFormat.JSON,
        events: [],
        isActive: true,
      }),
    ).toBe(false)
    expect(await repository.remove(999_999)).toBe(false)
    expect(await repository.findTarget(999_999)).toBeNull()
  })

  it('removes a webhook with its deliveries', async () => {
    const { id } = await repository.seedEntry()
    await deliveries.seedEntry({ webhookId: id })

    expect(await repository.remove(id)).toBe(true)

    expect(await repository.list()).toEqual([])
    expect(await deliveries.findAll()).toEqual([])
  })

  it('masks a url down to its scheme, host and last 4 characters', () => {
    expect(
      urlHintOf('https://hooks.example.com:8443/a/b/c?token=12345678'),
    ).toBe('https://hooks.example.com:8443/…5678')
  })
})
