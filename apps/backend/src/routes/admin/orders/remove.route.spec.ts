import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import removeRoute from './remove.route'

const remove = async (url = '/tournaments/4') =>
  await injectAs(removeRoute, { method: 'DELETE', url })

describe('DELETE /admin/orders/:id', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'ordersAdminRemove',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should remove the order as the staff user who asks', async () => {
    const removeMock = vi
      .spyOn(OrdersRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(
      4,
      expect.any(Date),
      ATTENDEE.userId,
      false,
    )
  })

  it('should give the stock back for an undone counter sale', async () => {
    const removeMock = vi
      .spyOn(OrdersRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove('/tournaments/4?restock=true')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(
      4,
      expect.any(Date),
      ATTENDEE.userId,
      true,
    )
  })

  it('should audit the restock, since a delete has no body', async () => {
    vi.spyOn(OrdersRepository.prototype, 'remove').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    await injectAs(
      removeRoute,
      { method: 'DELETE', url: '/tournaments/4?restock=true' },
      ATTENDEE,
      '/tournaments',
      prepare,
    )

    expect(audits[0]?.change).toEqual({ restock: true })
  })

  it('should add nothing to the audit for a plain remove', async () => {
    vi.spyOn(OrdersRepository.prototype, 'remove').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    await injectAs(
      removeRoute,
      { method: 'DELETE', url: '/tournaments/4' },
      ATTENDEE,
      '/tournaments',
      prepare,
    )

    expect(audits[0]?.change).toBeUndefined()
  })

  it('should reject a restock that is no boolean', async () => {
    const removeMock = vi.spyOn(OrdersRepository.prototype, 'remove')

    const response = await remove('/tournaments/4?restock=maybe')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown order', async () => {
    vi.spyOn(OrdersRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await remove()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(OrdersRepository.prototype, 'remove')

    const response = await remove('/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const removeMock = vi.spyOn(OrdersRepository.prototype, 'remove')

    const response = await injectAs(
      removeRoute,
      { method: 'DELETE', url: '/tournaments/4' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
