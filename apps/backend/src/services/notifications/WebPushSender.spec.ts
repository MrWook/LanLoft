import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sendNotification, WebPushError } from 'web-push'
import type { FastifyBaseLogger } from 'fastify'
import WebPushSender from './WebPushSender'

vi.mock('web-push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('web-push')>()),
  sendNotification: vi.fn(),
}))

const subscription = (id: number, userId: number) => ({
  id,
  userId,
  endpoint: `https://push/${id.toString()}`,
  p256dh: `key${id.toString()}`,
  auth: `auth${id.toString()}`,
  createdAt: new Date(),
})

describe('WebPushSender', () => {
  const findByUserIds = vi.fn()
  const removeByEndpoint = vi.fn()
  const findValue = vi.fn()
  const log = { warn: vi.fn() }
  const sender = new WebPushSender({
    subscriptions: { findByUserIds, removeByEndpoint },
    settings: { findValue },
    log: log as unknown as FastifyBaseLogger,
  })

  beforeEach(() => {
    vi.resetAllMocks()
    findValue.mockResolvedValue('Winter LAN')
    removeByEndpoint.mockResolvedValue(undefined)
    findByUserIds.mockResolvedValue([subscription(1, 7), subscription(2, 8)])
    vi.mocked(sendNotification).mockResolvedValue({
      statusCode: 201,
      body: '',
      headers: {},
    })
  })

  it('should send to every subscription of the recipients', async () => {
    await sender.send([7, 8], 'Hello', '/general/orders')

    expect(findByUserIds).toHaveBeenCalledWith([7, 8])
    expect(findValue).toHaveBeenCalledWith('name')
    expect(sendNotification).toHaveBeenCalledTimes(2)
    expect(sendNotification).toHaveBeenCalledWith(
      { endpoint: 'https://push/1', keys: { p256dh: 'key1', auth: 'auth1' } },
      JSON.stringify({
        title: 'Winter LAN',
        body: 'Hello',
        url: '/general/orders',
      }),
      { TTL: 3600, timeout: 5000 },
    )
  })

  it('should delete a subscription answered with 410', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new WebPushError('gone', 410, {}, '', 'https://push/1'),
    )

    await sender.send([7, 8], 'Hello', '/general/orders')

    expect(removeByEndpoint).toHaveBeenCalledTimes(1)
    expect(removeByEndpoint).toHaveBeenCalledWith('https://push/1')
  })

  it('should delete a subscription answered with 404', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new WebPushError('missing', 404, {}, '', 'https://push/2'),
    )

    await sender.send([7, 8], 'Hello', '/general/orders')

    expect(removeByEndpoint).toHaveBeenCalledWith('https://push/1')
  })

  it('should fall back to LanLoft as title without a name setting', async () => {
    findValue.mockResolvedValue(null)

    await sender.send([7], 'Hello', '/general/orders')

    expect(sendNotification).toHaveBeenCalledWith(
      expect.anything(),
      JSON.stringify({
        title: 'LanLoft',
        body: 'Hello',
        url: '/general/orders',
      }),
      expect.anything(),
    )
  })

  it('should not reject when deleting a gone subscription fails', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new WebPushError('gone', 410, {}, '', 'https://push/1'),
    )
    removeByEndpoint.mockRejectedValue(new Error('db down'))

    await expect(
      sender.send([7, 8], 'Hello', '/general/orders'),
    ).resolves.toBeUndefined()

    expect(sendNotification).toHaveBeenCalledTimes(2)
    expect(log.warn).toHaveBeenCalledTimes(1)
  })

  it('should keep a subscription answered with 500 and log', async () => {
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new WebPushError('broken', 500, {}, '', 'https://push/1'),
    )

    await sender.send([7, 8], 'Hello', '/general/orders')

    expect(removeByEndpoint).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledTimes(1)
  })

  it('should send nothing to users without a subscription', async () => {
    findByUserIds.mockResolvedValue([])

    await sender.send([7], 'Hello', '/general/orders')

    expect(sendNotification).not.toHaveBeenCalled()
  })
})
