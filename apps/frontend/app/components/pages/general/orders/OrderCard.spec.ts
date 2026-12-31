// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderCard from './OrderCard.vue'

const order: OrderEntry = {
  id: 12,
  userId: 3,
  username: 'anna',
  status: OrderStatus.ORDERED,
  isLocked: false,
  isPaid: false,
  note: 'ohne Eis',
  paymentMethodId: 1,
  paymentMethodName: 'Bar',
  total: 750,
  createdAt: '2019-11-22T12:40:00.000Z',
  statusChangedAt: '2019-11-22T12:40:00.000Z',
  lines: [
    {
      id: 1,
      kind: OrderLineKind.ITEM,
      itemId: 1,
      itemGroupId: null,
      name: 'Cola',
      price: 250,
      quantity: 1,
      contents: null,
    },
    {
      id: 2,
      kind: OrderLineKind.BUNDLE,
      itemId: null,
      itemGroupId: 4,
      name: 'Menü',
      price: 500,
      quantity: 1,
      contents: [{ itemId: 2, name: 'Chips', quantity: 1 }],
    },
  ],
}

const renderCard = (values: Partial<OrderEntry> = {}, canCancel = true) => {
  return renderComponent(OrderCard, {
    props: { order: { ...order, ...values }, canCancel },
  })
}

describe('OrderCard', () => {
  it('should show the number and the time of the order', () => {
    renderCard()

    const card = screen.getByTestId('order-card')
    expect(card).toHaveTextContent('#12')
    expect(within(card).getByTestId('order-time')).toHaveTextContent(
      'dateDayTime 2019-11-22T12:40:00.000Z',
    )
  })

  it('should show the status', () => {
    renderCard({ status: OrderStatus.READY })

    expect(screen.getByTestId('order-status')).toHaveTextContent(
      'pages.orders.status.ready',
    )
  })

  it('should show the lines of the order, a bundle with its contents', () => {
    renderCard()

    expect(
      screen
        .getAllByTestId('order-line-name')
        .map((name) => name.textContent.trim()),
    ).toEqual(['1× Cola', '1× Menü'])
    expect(screen.getByTestId('order-line-content')).toHaveTextContent(
      '1× Chips',
    )
  })

  it('should show the total, the payment method and that it is unpaid', () => {
    renderCard()

    expect(screen.getByTestId('order-total')).toHaveTextContent('currency 7.5')
    expect(screen.getByTestId('order-payment-method')).toHaveTextContent('Bar')
    expect(screen.getByTestId('order-paid')).toHaveTextContent(
      'pages.orders.own.unpaid',
    )
  })

  it('should show that it is paid', () => {
    renderCard({ isPaid: true })

    expect(screen.getByTestId('order-paid')).toHaveTextContent(
      'pages.orders.own.paid',
    )
  })

  // A canceled or rejected order owes nothing, and one paid from the balance got its money back: "unpaid" would read as
  // money still owed
  it.each([
    [OrderStatus.CANCELED, false],
    [OrderStatus.CANCELED, true],
    [OrderStatus.REJECTED, false],
    [OrderStatus.REJECTED, true],
  ])(
    'should not say whether a %s order (paid: %s) is paid',
    (status, isPaid) => {
      renderCard({ status, isPaid })

      expect(screen.queryByTestId('order-paid')).not.toBeInTheDocument()
      expect(screen.getByTestId('order-payment-method')).toHaveTextContent(
        'Bar',
      )
      expect(screen.getByTestId('order-total')).toHaveTextContent(
        'currency 7.5',
      )
    },
  )

  // The cancel refunds a charge on the balance, which clears paid: a canceled order still paid was paid at the counter
  it('should tell the attendee to collect the cash of a canceled paid order at the counter', () => {
    renderCard({ status: OrderStatus.CANCELED, isPaid: true })

    expect(screen.getByTestId('order-cash-owed')).toHaveTextContent(
      'pages.orders.own.cashOwed',
    )
  })

  it.each([
    [OrderStatus.CANCELED, false],
    [OrderStatus.REJECTED, true],
    [OrderStatus.ORDERED, true],
  ])(
    'should not tell of cash owed for a %s order (paid: %s)',
    (status, isPaid) => {
      renderCard({ status, isPaid })

      expect(screen.queryByTestId('order-cash-owed')).not.toBeInTheDocument()
    },
  )

  // A free order is booked as paid without taking any cash, so its cancel owes nothing
  it('should not tell of cash owed for a canceled free order', () => {
    renderCard({ status: OrderStatus.CANCELED, isPaid: true, total: 0 })

    expect(screen.queryByTestId('order-cash-owed')).not.toBeInTheDocument()
  })

  it('should still say whether a done order is paid', () => {
    renderCard({ status: OrderStatus.DONE })

    expect(screen.getByTestId('order-paid')).toHaveTextContent(
      'pages.orders.own.unpaid',
    )
  })

  it('should show the note', () => {
    renderCard()

    expect(screen.getByTestId('order-note')).toHaveTextContent('ohne Eis')
  })

  it('should leave out an empty note', () => {
    renderCard({ note: '' })

    expect(screen.queryByTestId('order-note')).not.toBeInTheDocument()
  })

  describe('canceling', () => {
    it('should offer it for an open order that is not locked', async () => {
      const view = renderCard()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.own.cancel' }),
      )

      expect(view.emitted('cancel')).toHaveLength(1)
    })

    it('should not offer it without the permission', () => {
      renderCard({}, false)

      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
    })

    it('should not offer it for a locked order', () => {
      renderCard({ isLocked: true })

      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
    })

    it.each([
      OrderStatus.READY,
      OrderStatus.DONE,
      OrderStatus.REJECTED,
      OrderStatus.CANCELED,
    ])('should not offer it for an order that is %s', (status) => {
      renderCard({ status })

      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
    })
  })

  describe('locked', () => {
    it.each([OrderStatus.ORDERED, OrderStatus.READY])(
      'should say that a locked order that is %s is being prepared',
      (status) => {
        renderCard({ status, isLocked: true })

        expect(screen.getByTestId('order-locked')).toHaveTextContent(
          'pages.orders.own.locked',
        )
      },
    )

    it('should say nothing about an order that is not locked', () => {
      renderCard()

      expect(screen.queryByTestId('order-locked')).not.toBeInTheDocument()
    })

    it.each([OrderStatus.DONE, OrderStatus.REJECTED, OrderStatus.CANCELED])(
      'should say nothing about a locked order that is %s',
      (status) => {
        renderCard({ status, isLocked: true })

        expect(screen.queryByTestId('order-locked')).not.toBeInTheDocument()
      },
    )
  })
})
