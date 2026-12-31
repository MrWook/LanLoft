// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  BalanceTransaction,
  BalanceTransactionsPage,
  OwnBalancePayload,
} from '@repo/shared/src/api/general/orders/balance.schema'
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
  hasMore: false,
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
  hasMore: false,
}

type LoadOlder = (before: number) => Promise<BalanceTransactionsPage | null>

const noOlder = vi.fn<LoadOlder>()

const renderBalance = (
  props: {
    balance?: OwnBalancePayload
    title?: string
    loadOlder?: typeof noOlder
  } = {},
  slots: Record<string, () => unknown> = {},
) =>
  renderComponent(OrderBalance, {
    props: { balance, loadOlder: noOlder, ...props },
    slots,
  })

// A top-up by its id, booked at the minute of the id
const topUp = (id: number): BalanceTransaction => ({
  id,
  kind: BalanceTransactionKind.TOP_UP,
  amount: 100 * id,
  orderId: null,
  foodRunId: null,
  createdAt: `2019-11-22T12:${String(id).padStart(2, '0')}:00.000Z`,
})
const pageOf = (
  ids: readonly number[],
  hasMore: boolean,
): BalanceTransactionsPage => ({
  transactions: ids.map(topUp),
  hasMore,
})
const balanceOf = (ids: readonly number[], hasMore: boolean) => ({
  balance: 1000,
  hasCard: true,
  ...pageOf(ids, hasMore),
})
const shownIds = () =>
  transactions().map((transaction) =>
    within(transaction)
      .getByTestId('order-balance-transaction-amount')
      .textContent.trim(),
  )
const amountsOf = (ids: readonly number[]) => ids.map((id) => `+currency ${id}`)
const loadMoreButton = () => screen.queryByTestId('order-balance-load-more')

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
    renderBalance({
      balance: { balance: 0, hasCard: false, transactions: [], hasMore: false },
    })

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

  describe('the older bookings', () => {
    it('should offer them only while there are more', () => {
      renderBalance()

      expect(loadMoreButton()).not.toBeInTheDocument()
    })

    it('should load the page below the last booking shown and append it', async () => {
      const loadOlder = vi
        .fn<typeof noOlder>()
        .mockResolvedValueOnce(pageOf([4, 3], true))
        .mockResolvedValueOnce(pageOf([2], false))
      renderBalance({ balance: balanceOf([6, 5], true), loadOlder })

      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      await flushPromises()
      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      await flushPromises()

      expect(loadOlder.mock.calls).toEqual([[5], [3]])
      expect(shownIds()).toEqual(amountsOf([6, 5, 4, 3, 2]))
      expect(loadMoreButton()).not.toBeInTheDocument()
    })

    it('should ask for one page at a time', async () => {
      const answers: ((page: BalanceTransactionsPage) => void)[] = []
      const loadOlder = vi.fn<LoadOlder>(
        () =>
          new Promise((resolve) => {
            answers.push(resolve)
          }),
      )
      renderBalance({ balance: balanceOf([6, 5], true), loadOlder })

      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      answers[0]?.(pageOf([4], false))
      await flushPromises()

      expect(loadOlder).toHaveBeenCalledOnce()
      expect(shownIds()).toEqual(amountsOf([6, 5, 4]))
    })

    it('should keep what is shown when the page fails to load', async () => {
      const loadOlder = vi.fn<LoadOlder>().mockResolvedValue(null)
      renderBalance({ balance: balanceOf([6, 5], true), loadOlder })

      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      await flushPromises()

      expect(shownIds()).toEqual(amountsOf([6, 5]))
      expect(loadMoreButton()).toBeInTheDocument()
    })

    it('should keep the older pages when the newest one loads again after a booking', async () => {
      const loadOlder = vi
        .fn<typeof noOlder>()
        .mockResolvedValue(pageOf([4, 3], true))
      const view = renderBalance({
        balance: balanceOf([6, 5], true),
        loadOlder,
      })
      await userEvent.click(screen.getByTestId('order-balance-load-more'))
      await flushPromises()

      await view.rerender({ balance: balanceOf([7, 6], true) })

      expect(shownIds()).toEqual(amountsOf([7, 6, 5, 4, 3]))
      expect(loadMoreButton()).toBeInTheDocument()
    })

    it('should drop a page that arrives after the history started over', async () => {
      const answers: ((page: BalanceTransactionsPage) => void)[] = []
      const loadOlder = vi.fn<LoadOlder>(
        () =>
          new Promise((resolve) => {
            answers.push(resolve)
          }),
      )
      const view = renderBalance({
        balance: balanceOf([6, 5], true),
        loadOlder,
      })
      await userEvent.click(screen.getByTestId('order-balance-load-more'))

      // more bookings than a page holds came in meanwhile
      await view.rerender({ balance: balanceOf([9, 8], true) })
      answers[0]?.(pageOf([4, 3], false))
      await flushPromises()

      expect(shownIds()).toEqual(amountsOf([9, 8]))
    })
  })
})
