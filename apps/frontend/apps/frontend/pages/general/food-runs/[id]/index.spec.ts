// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  FoodRunPerson,
  GetFoodRunResponse,
} from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'
import FoodRunPage from './index.vue'

const { get, setStatus, setLines, setPaid, canJoin, apiBalance, canList } =
  vi.hoisted(() => ({
    get: vi.fn(),
    setStatus: vi.fn(),
    setLines: vi.fn(),
    setPaid: vi.fn(),
    canJoin: { value: true },
    apiBalance: vi.fn(),
    canList: { value: true },
  }))
vi.mock('~/composables/pages/general/useFoodRuns', () => ({
  default: () => ({
    get,
    setStatus,
    setLines,
    setPaid,
    edit: vi.fn(),
    create: vi.fn(),
    canJoin,
    canHost: { value: true },
  }),
}))
vi.mock('~/composables/pages/general/useOrders', () => ({
  default: () => ({ apiBalance, isAllowedToListOwn: canList }),
}))

const ownUserId = 3

const bob: FoodRunPerson = {
  userId: 4,
  displayName: 'Bob',
  payment: FoodRunPayment.CASH,
  share: 1100,
  chargedAmount: 0,
  paidAt: null,
  lines: [
    {
      id: 4,
      menuItemId: 12,
      name: 'Salami',
      price: 1100,
      quantity: 1,
      note: '',
    },
  ],
}

const own: FoodRunPerson = {
  userId: ownUserId,
  displayName: 'Zoe',
  payment: FoodRunPayment.CASH,
  share: 950,
  chargedAmount: 0,
  paidAt: null,
  lines: [
    {
      id: 1,
      menuItemId: 11,
      name: 'Margherita',
      price: 950,
      quantity: 1,
      note: 'extra basil',
    },
  ],
}

const createRun = (
  overrides: Partial<GetFoodRunResponse> = {},
): GetFoodRunResponse => ({
  id: 5,
  title: 'Pizza',
  description: 'Luigi on the corner',
  deadline: '2099-11-24T19:00:00.000Z',
  status: FoodRunStatus.OPEN,
  host: { id: 1, displayName: 'Gordon' },
  orderedAt: null,
  deliveredAt: null,
  canManage: false,
  menu: [
    { id: 11, name: 'Margherita', price: 950, addedByUserId: null },
    { id: 12, name: 'Salami', price: 1100, addedByUserId: null },
  ],
  people: [bob, own],
  itemTotals: [
    { menuItemId: 11, name: 'Margherita', quantity: 1, notes: ['extra basil'] },
    { menuItemId: 12, name: 'Salami', quantity: 1, notes: [] },
  ],
  total: 2050,
  ...overrides,
})

const renderPage = async () => {
  const view = renderComponent(FoodRunPage, {
    global: { mocks: { $t: translateWithParams } },
  })
  await flushPromises()
  return view
}

const detail = 'pages.foodRuns.detail'

describe('food run page', () => {
  beforeEach(() => {
    useRoute().params.id = '5'
    useUser().user.value.userId = ownUserId
    get.mockReset().mockResolvedValue(createRun())
    setStatus.mockReset().mockResolvedValue(true)
    setLines.mockReset().mockResolvedValue(true)
    setPaid.mockReset().mockResolvedValue(true)
    apiBalance
      .mockReset()
      .mockResolvedValue({ balance: 500, hasCard: false, transactions: [] })
    canJoin.value = true
    canList.value = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the run with its host, deadline and summary', async () => {
    await renderPage()

    expect(get).toHaveBeenCalledWith(5)
    expect(screen.getByTestId('page-header-title')).toHaveTextContent('Pizza')
    expect(screen.getByTestId('food-run-host')).toHaveTextContent('Gordon')
    expect(screen.getByTestId('food-run-deadline')).toHaveTextContent(
      'dateDayTime 2099-11-24T19:00:00.000Z',
    )
    expect(screen.getByTestId('food-run-description')).toHaveTextContent(
      'Luigi on the corner',
    )
    expect(screen.getByTestId('food-run-status')).toHaveTextContent(
      'pages.foodRuns.statuses.open',
    )
    expect(screen.getAllByTestId('food-run-person')).toHaveLength(2)
  })

  it('says so when the run does not exist', async () => {
    get.mockResolvedValue(null)
    await renderPage()

    expect(screen.getByTestId('food-run-not-found')).toBeInTheDocument()
  })

  it('does not ask the server for an id that is no number', async () => {
    useRoute().params.id = 'abc'
    await renderPage()

    expect(screen.getByTestId('food-run-not-found')).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })

  it('shows quantity pickers only while the run accepts lines', async () => {
    vi.useFakeTimers({
      now: new Date('2026-11-24T18:58:00.000Z'),
      toFake: [
        'Date',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
      ],
    })
    get.mockResolvedValue(createRun({ deadline: '2026-11-24T19:00:00.000Z' }))
    await renderPage()

    expect(screen.getAllByTestId('food-run-join-row')).toHaveLength(2)
    expect(screen.getAllByTestId('food-run-quantity-more')).toHaveLength(2)
    expect(screen.getByTestId('food-run-countdown')).toHaveTextContent(
      `${detail}.closesIn {"time":"0:02"}`,
    )
    expect(screen.queryByTestId('food-run-join-closed')).toBeNull()

    // The clock passes the deadline while the page stays open.
    vi.setSystemTime(new Date('2026-11-24T19:00:01.000Z'))
    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(screen.getByTestId('food-run-join-closed')).toBeInTheDocument()
    expect(screen.queryByTestId('food-run-quantity-more')).toBeNull()
    expect(screen.queryByTestId('food-run-join-save')).toBeNull()
    expect(screen.queryByTestId('food-run-countdown')).toBeNull()
    // The own lines stay readable.
    expect(screen.getAllByTestId('food-run-join-row')).toHaveLength(2)
  })

  it('shows no join form without foodRunsJoin or once the run is ordered', async () => {
    canJoin.value = false
    const view = await renderPage()
    expect(screen.queryByTestId('food-run-join')).toBeNull()
    view.unmount()

    canJoin.value = true
    get.mockResolvedValue(createRun({ status: FoodRunStatus.ORDERED }))
    await renderPage()
    expect(screen.queryByTestId('food-run-join')).toBeNull()
  })

  it('offers balance or cash and shows the own balance', async () => {
    await renderPage()

    expect(apiBalance).toHaveBeenCalled()
    expect(screen.getByTestId('food-run-own-balance')).toHaveTextContent(
      'currency 5',
    )
    // The form starts from the own lines and payment.
    const [margherita] = screen.getAllByTestId('food-run-join-row')
    expect(
      within(margherita).getByTestId('food-run-quantity'),
    ).toHaveTextContent('1')
    expect(
      screen.getByLabelText('pages.foodRuns.join.payment.cash'),
    ).toBeChecked()
    expect(screen.getByTestId('food-run-join-save')).toBeDisabled()
    expect(screen.getByTestId('food-run-join-total')).toHaveTextContent(
      'currency 9.5',
    )
    expect(screen.queryByTestId('food-run-balance-low')).toBeNull()

    await userEvent.click(
      screen.getByLabelText('pages.foodRuns.join.payment.balance'),
    )
    // 9.50 is more than the 5.00 on the balance.
    expect(screen.getByTestId('food-run-balance-low')).toBeInTheDocument()

    await userEvent.click(
      within(margherita).getByTestId('food-run-quantity-more'),
    )
    expect(screen.getByTestId('food-run-join-total')).toHaveTextContent(
      'currency 19',
    )
    await userEvent.click(screen.getByTestId('food-run-join-save'))

    expect(setLines).toHaveBeenCalledWith(5, {
      payment: FoodRunPayment.BALANCE,
      lines: [{ menuItemId: 11, quantity: 2, note: 'extra basil' }],
    })
    await waitFor(() => {
      expect(get).toHaveBeenCalledTimes(2)
    })
  })

  // The host's own lines are never booked, so a payment choice would mean nothing to them.
  it('offers the host no payment choice and no balance warning', async () => {
    get.mockResolvedValue(
      createRun({
        host: { id: ownUserId, displayName: 'Zoe' },
        people: [bob, { ...own, payment: FoodRunPayment.BALANCE }],
      }),
    )
    await renderPage()

    expect(screen.getAllByTestId('food-run-join-row')).toHaveLength(2)
    expect(
      screen.queryByLabelText('pages.foodRuns.join.payment.balance'),
    ).toBeNull()
    expect(
      screen.queryByLabelText('pages.foodRuns.join.payment.cash'),
    ).toBeNull()
    // 9.50 is more than the 5.00 on the balance, which does not matter to the host.
    expect(screen.queryByTestId('food-run-balance-low')).toBeNull()
  })

  it('hides the own balance without ordersList', async () => {
    canList.value = false
    await renderPage()

    expect(apiBalance).not.toHaveBeenCalled()
    expect(screen.queryByTestId('food-run-own-balance')).toBeNull()
    expect(
      screen.getByLabelText('pages.foodRuns.join.payment.balance'),
    ).toBeInTheDocument()
  })

  it('drops a line when its quantity goes back to zero', async () => {
    await renderPage()

    const [margherita] = screen.getAllByTestId('food-run-join-row')
    await userEvent.click(
      within(margherita).getByTestId('food-run-quantity-less'),
    )
    await userEvent.click(screen.getByTestId('food-run-join-save'))

    expect(setLines).toHaveBeenCalledWith(5, {
      payment: FoodRunPayment.CASH,
      lines: [],
    })
  })

  it('shows host controls only with canManage', async () => {
    const view = await renderPage()
    for (const id of [
      'food-run-edit',
      'food-run-send',
      'food-run-deliver',
      'food-run-cancel',
    ]) {
      expect(screen.queryByTestId(id)).toBeNull()
    }
    // Everyone may print the summary.
    expect(screen.getByTestId('food-run-print')).toBeInTheDocument()
    view.unmount()

    get.mockResolvedValue(createRun({ canManage: true }))
    const open = await renderPage()
    expect(screen.getByTestId('food-run-edit')).toBeInTheDocument()
    expect(screen.queryByTestId('food-run-deliver')).toBeNull()
    await userEvent.click(screen.getByTestId('food-run-send'))
    expect(setStatus).toHaveBeenCalledWith(5, FoodRunStatus.ORDERED)
    await waitFor(() => {
      expect(get).toHaveBeenCalledTimes(3)
    })
    open.unmount()

    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
    )
    await renderPage()
    expect(screen.queryByTestId('food-run-edit')).toBeNull()
    expect(screen.queryByTestId('food-run-send')).toBeNull()
    await userEvent.click(screen.getByTestId('food-run-deliver'))
    expect(setStatus).toHaveBeenCalledWith(5, FoodRunStatus.DELIVERED)
  })

  it('offers cancel with a refund warning while open or ordered, never once delivered', async () => {
    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
    )
    const view = await renderPage()

    await userEvent.click(screen.getByTestId('food-run-cancel'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
      `${detail}.cancelWarning`,
    )
    expect(setStatus).not.toHaveBeenCalled()
    await userEvent.click(
      dialog.getByRole('button', { name: `${detail}.cancel` }),
    )
    expect(setStatus).toHaveBeenCalledWith(5, FoodRunStatus.CANCELED)
    view.unmount()

    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.DELIVERED }),
    )
    await renderPage()
    expect(screen.queryByTestId('food-run-cancel')).toBeNull()
  })

  it('marks a cash payer paid', async () => {
    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
    )
    await renderPage()

    const [bobRow] = screen.getAllByTestId('food-run-person')
    await userEvent.click(within(bobRow).getByTestId('food-run-mark-paid'))

    expect(setPaid).toHaveBeenCalledWith(5, bob.userId, true)
    await waitFor(() => {
      expect(get).toHaveBeenCalledTimes(2)
    })
  })

  it('reloads on the food runs and the orders topics', async () => {
    setLiveUpdatesConnected(true)
    await renderPage()
    get.mockClear()
    apiBalance.mockClear()
    get.mockResolvedValue(createRun({ title: 'Pizza Night' }))

    publishLiveUpdate(LiveUpdateTopic.ORDERS)

    expect(await screen.findByText('Pizza Night')).toBeInTheDocument()
    expect(apiBalance).toHaveBeenCalled()
  })

  it('keeps the run when a reload fails', async () => {
    setLiveUpdatesConnected(true)
    await renderPage()
    get.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)
    await flushPromises()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent('Pizza')
    expect(screen.queryByTestId('food-run-not-found')).toBeNull()
  })

  it('drops an older answer that arrives after a newer one', async () => {
    setLiveUpdatesConnected(true)
    await renderPage()
    let answerFirst: (value: GetFoodRunResponse) => void = vi.fn()
    get.mockReturnValueOnce(
      // eslint-disable-next-line compat/compat
      new Promise((resolve) => {
        answerFirst = resolve
      }),
    )
    get.mockResolvedValue(createRun({ title: 'Pizza Night' }))

    publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)
    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()
    answerFirst(createRun({ title: 'Pizza Old' }))
    await flushPromises()

    expect(get).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'Pizza Night',
    )
  })
})
