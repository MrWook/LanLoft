import { describe, expect, it, vi } from 'vitest'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  ORDERS_PERMISSION_GROUP_NAME,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import {
  NOTIFICATION_AREAS,
  NotificationArea,
} from '@repo/shared/src/api/notificationAreas'
import { NOTIFICATION_PATHS } from '@repo/shared/src/api/notificationPaths'
import UsersRepository from '../../../../db/repository/Users'
import { NotificationKey } from '../../../../services/notifications/messages'
import setupFastify from '../../../../../tests/setup/setupFastify'
import notifyLowStock from './notifyLowStock'

const setup = async () => {
  const fastify = await setupFastify()
  const findRecipients = vi
    .spyOn(UsersRepository.prototype, 'findActiveIdsByGroupNames')
    .mockResolvedValue([4, 5])
  const notify = vi.spyOn(fastify.notifier, 'notify').mockResolvedValue(true)
  const logError = vi.spyOn(fastify.log, 'error')
  return { fastify, findRecipients, notify, logError }
}

describe('notifyLowStock', () => {
  it('reads and sends nothing for an empty list', async () => {
    const { fastify, findRecipients, notify } = await setup()

    await notifyLowStock(fastify, [])

    expect(findRecipients).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })

  it('tells the active users of admin and orders about each item', async () => {
    const { fastify, findRecipients, notify } = await setup()

    await notifyLowStock(fastify, [
      { id: 3, name: 'Cola', stock: 2 },
      { id: 7, name: 'Chips', stock: 0 },
    ])

    expect(findRecipients).toHaveBeenCalledExactlyOnceWith([
      ADMIN_PERMISSION_GROUP_NAME,
      ORDERS_PERMISSION_GROUP_NAME,
    ])
    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenNthCalledWith(
      1,
      [4, 5],
      NotificationKey.STOCK_LOW,
      { name: 'Cola', stock: '2' },
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [4, 5],
      NotificationKey.STOCK_LOW,
      { name: 'Chips', stock: '0' },
    )
  })

  it('files the alert under the orders area with the shopping list as its push path', () => {
    expect(NOTIFICATION_AREAS[NotificationKey.STOCK_LOW]).toBe(
      NotificationArea.ORDERS,
    )
    expect(NOTIFICATION_PATHS[NotificationKey.STOCK_LOW]).toBe(
      '/admin/orders?tab=shoppingList',
    )
  })

  it('only logs a failing lookup of the recipients', async () => {
    const { fastify, findRecipients, notify, logError } = await setup()
    findRecipients.mockRejectedValue(new Error('db down'))

    await expect(
      notifyLowStock(fastify, [{ id: 3, name: 'Cola', stock: 2 }]),
    ).resolves.toBeUndefined()

    expect(notify).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('only logs a failing send', async () => {
    const { fastify, notify, logError } = await setup()
    notify.mockRejectedValue(new Error('push down'))

    await expect(
      notifyLowStock(fastify, [{ id: 3, name: 'Cola', stock: 2 }]),
    ).resolves.toBeUndefined()

    expect(logError).toHaveBeenCalledTimes(1)
  })
})
