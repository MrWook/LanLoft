import type { FastifyBaseLogger, FastifyRequest } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import type { OrderMoney } from '../../db/repository/Orders'
import { readAudit } from '../auditLog/auditContext'
import { auditOrderMoney } from './auditOrderMoney'

const money = (overrides: Partial<OrderMoney> = {}): OrderMoney => ({
  orderId: 12,
  userId: 3,
  total: 750,
  paymentMethod: { id: 1, name: 'Guthaben' },
  refund: { status: 'refunded', amount: 750, balance: { from: 250, to: 1000 } },
  cashToHandBack: 0,
  ...overrides,
})

const audit = (value: OrderMoney, change?: Record<string, unknown>) => {
  const request = {} as FastifyRequest
  const warn = vi.fn()
  const log = { warn } as unknown as FastifyBaseLogger
  auditOrderMoney(request, log, value, change)
  return { change: readAudit(request), warn }
}

describe('auditOrderMoney', () => {
  it('should record the money of the order with the order as target', () => {
    const { change, warn } = audit(money())

    expect(change).toMatchObject({
      targetId: 12,
      isForced: true,
      change: {
        userId: 3,
        total: 750,
        paymentMethod: { id: 1, name: 'Guthaben' },
        refund: {
          status: 'refunded',
          amount: 750,
          balance: { from: 250, to: 1000 },
        },
      },
    })
    expect(change?.change).not.toHaveProperty('cashToHandBack')
    expect(warn).not.toHaveBeenCalled()
  })

  it('should record the cash to hand back only when there is some', () => {
    const { change } = audit(
      money({ refund: { status: 'none' }, cashToHandBack: 750 }),
    )

    expect(change?.change).toMatchObject({
      refund: { status: 'none' },
      cashToHandBack: 750,
    })
  })

  it('should keep the change the route records next to the money', () => {
    const { change } = audit(money(), { restock: true })

    expect(change?.change).toMatchObject({ restock: true, total: 750 })
  })

  // The money is what the order really moved, so a route's change can't overwrite it
  it('should let the money win over a change of the same name', () => {
    const { change } = audit(money(), { total: 1 })

    expect(change?.change).toMatchObject({ total: 750 })
  })

  it('should record a payment a done order keeps without a warning', () => {
    const { change, warn } = audit(
      money({ refund: { status: 'kept', amount: 750 } }),
    )

    expect(change?.change).toMatchObject({
      refund: { status: 'kept', amount: 750 },
    })
    expect(warn).not.toHaveBeenCalled()
  })

  // Nobody would learn otherwise that the charge is on no balance any more
  it('should warn about a refund skipped for a deleted user', () => {
    const { change, warn } = audit(
      money({ userId: null, refund: { status: 'skipped', amount: 750 } }),
    )

    expect(change?.change).toMatchObject({
      userId: null,
      refund: { status: 'skipped', amount: 750 },
    })
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      { orderId: 12, amount: 750 },
      'The order was charged on the balance of a deleted user, so its refund was skipped',
    )
  })
})
