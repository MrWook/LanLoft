// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen, within } from '@testing-library/vue'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { MenuRoutes } from '~/composables/useSettings'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import setMenu from '~~/tests/utils/setMenu'
import OrderBalance from './OrderBalance.vue'

vi.mock('~/utils/getMenu')

const foodRunsMenu: MenuRoutes[] = [
  {
    id: 39,
    key: 'foodRuns',
    isActive: true,
    needPermission: true,
    permissionRouteName: 'foodRunsList',
    props: { to: '/general/food-runs' },
  },
]

// a food run's payment, after the run was sent
const foodRunPayment: OwnBalancePayload = {
  balance: 0,
  hasCard: true,
  transactions: [
    {
      id: 5,
      kind: BalanceTransactionKind.FOOD_RUN_PAYMENT,
      amount: -1200,
      orderId: null,
      foodRunId: 7,
      createdAt: '2019-11-22T14:00:00.000Z',
    },
  ],
}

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
      foodRunId: null,
      createdAt: '2019-11-22T13:10:00.000Z',
    },
    {
      id: 3,
      kind: BalanceTransactionKind.PAYMENT,
      amount: -600,
      orderId: 12,
      foodRunId: null,
      createdAt: '2019-11-22T13:00:00.000Z',
    },
    {
      id: 2,
      kind: BalanceTransactionKind.PAYOUT,
      amount: -750,
      orderId: null,
      foodRunId: null,
      createdAt: '2019-11-22T12:30:00.000Z',
    },
    {
      id: 1,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 2000,
      orderId: null,
      foodRunId: null,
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
          .textContent.trim(),
      ),
    ).toEqual([
      'pages.orders.balance.kinds.refund #12',
      'pages.orders.balance.kinds.payment #12',
      'pages.orders.balance.kinds.payout',
      'pages.orders.balance.kinds.topUp',
    ])
  })

  it('should link a food run booking to its run', () => {
    setMenu(foodRunsMenu)
    grantPermissions('foodRunsList')
    renderBalance({ balance: foodRunPayment })

    const link = screen.getByTestId('order-balance-food-run')
    expect(link).toHaveAttribute('href', '/general/food-runs/7')
    expect(link).toHaveTextContent('pages.orders.balance.kinds.foodRunPayment')
  })

  it.each([
    ['without the permission', [], foodRunPayment],
    [
      'once the run is gone',
      ['foodRunsList'],
      {
        ...foodRunPayment,
        transactions: [{ ...foodRunPayment.transactions[0], foodRunId: null }],
      },
    ],
  ])(
    'should name a food run booking without a link %s',
    (_name, permissions, payload) => {
      setMenu(foodRunsMenu)
      grantPermissions(...permissions)
      renderBalance({ balance: payload })

      expect(
        screen.queryByTestId('order-balance-food-run'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('order-balance-kind')).toHaveTextContent(
        'pages.orders.balance.kinds.foodRunPayment',
      )
    },
  )

  it('should sign the amount of a transaction: a refund and a top-up add, a payment and a payout take', () => {
    renderBalance()

    expect(
      transactions().map((transaction) =>
        within(transaction)
          .getByTestId('order-balance-transaction-amount')
          .textContent.trim(),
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
