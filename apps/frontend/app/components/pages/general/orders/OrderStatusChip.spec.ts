// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderStatusChip from './OrderStatusChip.vue'

describe('OrderStatusChip', () => {
  it.each(Object.values(OrderStatus))('should name the status %s', (status) => {
    renderComponent(OrderStatusChip, { props: { status, isLocked: false } })

    expect(screen.getByTestId('order-status')).toHaveTextContent(
      `pages.orders.status.${status}`,
    )
  })

  it.each([OrderStatus.ORDERED, OrderStatus.READY])(
    'should mark a locked order that is still %s',
    (status) => {
      renderComponent(OrderStatusChip, { props: { status, isLocked: true } })

      expect(screen.getByTestId('order-status-locked')).toBeInTheDocument()
    },
  )

  it('should not mark an order that is not locked', () => {
    renderComponent(OrderStatusChip, {
      props: { status: OrderStatus.ORDERED, isLocked: false },
    })

    expect(screen.queryByTestId('order-status-locked')).not.toBeInTheDocument()
  })

  // nothing changes for the attendee once the order is closed, the lock no longer means anything
  it.each([OrderStatus.DONE, OrderStatus.REJECTED, OrderStatus.CANCELED])(
    'should not mark a locked order that is %s',
    (status) => {
      renderComponent(OrderStatusChip, { props: { status, isLocked: true } })

      expect(
        screen.queryByTestId('order-status-locked'),
      ).not.toBeInTheDocument()
    },
  )
})
