import { describe, expect, it } from 'vitest'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import { adminOrderActions } from './orderActions'

const { ORDERED, READY, DONE, REJECTED, CANCELED } = OrderStatus

describe('adminOrderActions', () => {
  it.each([
    [ORDERED, [READY, DONE, REJECTED]],
    [READY, [DONE, ORDERED, REJECTED]],
    [DONE, [READY]],
  ])(
    'should offer %s the statuses %j, in the order of the buttons',
    (status, expected) => {
      expect(adminOrderActions({ status })).toEqual(expected)
    },
  )

  it.each([[REJECTED], [CANCELED]])(
    'should offer nothing for an order that is %s',
    (status) => {
      expect(adminOrderActions({ status })).toEqual([])
    },
  )
})
