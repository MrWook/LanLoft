// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { screen, within } from '@testing-library/vue'
import { type OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderBalance from './OrderBalance.vue'

// newest first, as the route sends them
const balance: OwnBalancePayload = {
  balance: 1250,
  hasCard: true,
  transactions: [
    {
      id: 4,
      kind: BalanceTransactionKind.REFUND,
      amount: 600,
      orderId: 12,
      createdAt: '2019-11-22T13:10:00.000Z',
    },
    {
      id: 3,
      kind: BalanceTransactionKind.PAYMENT,
      amount: -600,
      orderId: 12,
      createdAt: '2019-11-22T13:00:00.000Z',
    },
    {
      id: 2,
      kind: BalanceTransactionKind.PAYOUT,
      amount: -750,
      orderId: null,
      createdAt: '2019-11-22T12:30:00.000Z',
    },
    {
      id: 1,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 2000,
      orderId: null,
      createdAt: '2019-11-22T12:00:00.000Z',
    },
  ],
}

const renderBalance = (
  props: { balance?: OwnBalancePayload; title?: string } = {},
  slots: Record<string, () => unknown> = {},
) =>
  renderComponent(OrderBalance, {
    props: { balance, ...props },
    slots,
  })

const transactions = () => screen.queryAllByTestId('order-balance-transaction')

describe('OrderBalance', () => {
  it('should be titled with the balance', () => {
    renderBalance()

    expect(screen.getByTestId('widget-header-text')).toHaveTextContent(
      'pages.orders.balance.title',
    )
  })

  it('should take another title, e.g. the name of the account at the counter', () => {
    renderBalance({ title: 'anna' })

    expect(screen.getByTestId('widget-header-text')).toHaveTextContent('anna')
  })

  it('should show the amount in euros', () => {
    renderBalance()

    expect(screen.getByTestId('order-balance-amount')).toHaveTextContent(
      'currency 12.5',
    )
  })

  // Vuetify 4 has no text-h* classes any more, which left the amount at body size
  it('should show the amount large', () => {
    renderBalance()

    expect(screen.getByTestId('order-balance-amount')).toHaveClass(
      'text-headline-small',
    )
  })

  it.each([
    [true, 'pages.orders.balance.card'],
    [false, 'pages.orders.balance.noCard'],
  ])('should say whether a card is linked (%s)', (hasCard, text) => {
    renderBalance({ balance: { ...balance, hasCard } })

    expect(screen.getByTestId('order-balance-card')).toHaveTextContent(text)
  })

  it('should show the transactions in the order the route sent them, with their kind', () => {
    renderBalance()

    expect(
      transactions().map((transaction) =>
        within(transaction)
          .getByTestId('order-balance-kind')
          .textContent?.trim(),
      ),
    ).toEqual([
      'pages.orders.balance.kinds.refund #12',
      'pages.orders.balance.kinds.payment #12',
      'pages.orders.balance.kinds.payout',
      'pages.orders.balance.kinds.topUp',
    ])
  })

  it('should sign the amount of a transaction: a refund and a top-up add, a payment and a payout take', () => {
    renderBalance()

    expect(
      transactions().map((transaction) =>
        within(transaction)
          .getByTestId('order-balance-transaction-amount')
          .textContent?.trim(),
      ),
    ).toEqual(['+currency 6', '−currency 6', '−currency 7.5', '+currency 20'])
  })

  it('should show when a transaction was booked', () => {
    renderBalance()

    const time = within(transactions()[3]).getByTestId(
      'order-balance-transaction-time',
    )
    expect(time).toHaveTextContent('dateDayTime 2019-11-22T12:00:00.000Z')
    expect(time).toHaveAttribute('datetime', '2019-11-22T12:00:00.000Z')
  })

  it('should show no list without transactions', () => {
    renderBalance({ balance: { balance: 0, hasCard: false, transactions: [] } })

    expect(transactions()).toEqual([])
    expect(screen.getByTestId('order-balance-amount')).toHaveTextContent(
      'currency 0',
    )
  })

  it('should show the actions it is given', () => {
    renderBalance({}, { actions: () => h('button', 'top up') })

    expect(
      within(screen.getByTestId('widget-content-action')).getByRole('button', {
        name: 'top up',
      }),
    ).toBeInTheDocument()
  })

  it('should show no action bar without actions', () => {
    renderBalance()

    expect(
      screen.queryByTestId('widget-content-action'),
    ).not.toBeInTheDocument()
  })
})
