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
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { StatusFoodRunPayload } from '@repo/shared/src/api/general/foodRuns/statusFoodRun.schema'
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

const {
  get,
  setStatus,
  setLines,
  setPaid,
  addMenuItem,
  editMenuItem,
  removeMenuItem,
  canJoin,
  apiBalance,
  canList,
  canSaveRestaurant,
} = vi.hoisted(() => ({
  get: vi.fn(),
  setStatus: vi.fn(),
  setLines: vi.fn(),
  setPaid: vi.fn(),
  addMenuItem: vi.fn(),
  editMenuItem: vi.fn(),
  removeMenuItem: vi.fn(),
  canJoin: { value: true },
  apiBalance: vi.fn(),
  canList: { value: true },
  canSaveRestaurant: { value: true },
}))
vi.mock('~/composables/pages/general/useFoodRuns', () => ({
  default: () => ({
    get,
    setStatus,
    setLines,
    setPaid,
    addMenuItem,
    editMenuItem,
    removeMenuItem,
    edit: vi.fn(),
    create: vi.fn(),
    canJoin,
    canHost: { value: true },
  }),
}))
vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: () => ({
    isAllowedToSave: canSaveRestaurant,
    list: vi.fn().mockResolvedValue([]),
    saveFromRun: vi.fn(),
    saveBack: vi.fn(),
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
  restaurant: null,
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
const settled = 'pages.foodRuns.settlement'

const nothingToSettle: StatusFoodRunPayload = {
  cashToHandBack: [],
  hostTopUp: 0,
}

describe('food run page', () => {
  beforeEach(() => {
    useRoute().params.id = '5'
    useUser().user.value.userId = ownUserId
    get.mockReset().mockResolvedValue(createRun())
    setStatus.mockReset().mockResolvedValue(nothingToSettle)
    setLines.mockReset().mockResolvedValue(true)
    setPaid.mockReset().mockResolvedValue(true)
    addMenuItem.mockReset().mockResolvedValue(21)
    editMenuItem.mockReset().mockResolvedValue(true)
    removeMenuItem.mockReset().mockResolvedValue(true)
    apiBalance.mockReset().mockResolvedValue({
      balance: 500,
      hasCard: false,
      transactions: [],
      hasMore: false,
    })
    canJoin.value = true
    canList.value = true
    canSaveRestaurant.value = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the run with its host, deadline and summary', async () => {
    await renderPage()

    expect(get).toHaveBeenCalledWith(5, expect.any(Function))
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
    get.mockImplementation(
      async (_id: number, onError: (code: unknown) => boolean) => {
        // The page takes the not found code, so no toast shows on top of the text.
        expect(onError('notFound')).toBe(true)
        return null
      },
    )
    await renderPage()

    expect(screen.getByTestId('food-run-not-found')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('says that the first load failed and loads again on retry', async () => {
    get.mockImplementation(
      async (_id: number, onError: (code: unknown) => boolean) => {
        // Any other failure keeps its toast.
        expect(onError('internalServerError')).toBe(false)
        return null
      },
    )
    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('food-run-not-found')).toBeNull()

    get.mockReset().mockResolvedValue(createRun())
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent('Pizza')
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('names the dish on its quantity buttons', async () => {
    await renderPage()

    expect(
      screen.getByRole('button', {
        name: translateWithParams('pages.foodRuns.join.more', {
          name: 'Salami',
        }),
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: translateWithParams('pages.foodRuns.join.less', {
          name: 'Margherita',
        }),
      }),
    ).toBeInTheDocument()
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
    vi.mocked(useI18n().t).mockImplementation(
      (key: string | number, params?: Record<string, unknown>) =>
        translateWithParams(String(key), params),
    )
    await renderPage()

    expect(screen.getAllByTestId('food-run-join-row')).toHaveLength(2)
    expect(screen.getAllByTestId('food-run-quantity-more')).toHaveLength(2)
    expect(screen.getByTestId('food-run-countdown')).toHaveTextContent(
      `pages.foodRuns.closesIn {"time":"timeLeft.minutes {\\"minutes\\":2}"}`,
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

  it('hides a shown balance once ordersList went away', async () => {
    setLiveUpdatesConnected(true)
    await renderPage()
    expect(screen.getByTestId('food-run-own-balance')).toBeInTheDocument()
    canList.value = false

    publishLiveUpdate(LiveUpdateTopic.ORDERS)

    await waitFor(() => {
      expect(screen.queryByTestId('food-run-own-balance')).toBeNull()
    })
  })

  it('keeps the shown balance when its reload fails', async () => {
    setLiveUpdatesConnected(true)
    await renderPage()
    apiBalance.mockClear().mockResolvedValue(null)
    get.mockResolvedValue(createRun({ title: 'Pizza Night' }))

    publishLiveUpdate(LiveUpdateTopic.ORDERS)

    expect(await screen.findByText('Pizza Night')).toBeInTheDocument()
    expect(apiBalance).toHaveBeenCalled()
    expect(screen.getByTestId('food-run-own-balance')).toHaveTextContent(
      'currency 5',
    )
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

  // The server refuses any change but a note while the share is marked paid, so the page offers only the notes.
  it('locks the dishes and the payment of a share marked paid but keeps its notes', async () => {
    get.mockResolvedValue(
      createRun({
        people: [bob, { ...own, paidAt: '2099-11-24T18:00:00.000Z' }],
      }),
    )
    await renderPage()

    expect(screen.getByTestId('food-run-join-share-paid')).toHaveTextContent(
      'pages.foodRuns.join.sharePaid',
    )
    screen.getAllByTestId('food-run-quantity-less').forEach((button) => {
      expect(button).toBeDisabled()
    })
    screen.getAllByTestId('food-run-quantity-more').forEach((button) => {
      expect(button).toBeDisabled()
    })
    expect(
      screen.getByLabelText('pages.foodRuns.join.payment.balance'),
    ).toBeDisabled()

    const note = screen.getByLabelText('pages.foodRuns.join.note')
    await userEvent.clear(note)
    await userEvent.type(note, 'no basil')
    await userEvent.click(screen.getByTestId('food-run-join-save'))

    expect(setLines).toHaveBeenCalledWith(5, {
      payment: FoodRunPayment.CASH,
      lines: [{ menuItemId: 11, quantity: 1, note: 'no basil' }],
    })
  })

  it('shows no paid hint for a share without a paid mark', async () => {
    await renderPage()

    expect(screen.queryByTestId('food-run-join-share-paid')).toBeNull()
    expect(
      screen.getAllByTestId('food-run-quantity-more').at(0),
    ).not.toBeDisabled()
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
    // Sending charges the balances, so it asks first.
    const sendDialog = within(await screen.findByRole('dialog'))
    expect(sendDialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
      `${detail}.sendWarning`,
    )
    expect(setStatus).not.toHaveBeenCalled()
    await userEvent.click(
      sendDialog.getByRole('button', { name: `${detail}.send` }),
    )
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

  it('sends one status change for a double click', async () => {
    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
    )
    const answer: {
      resolve: (changed: StatusFoodRunPayload | null) => void
    } = {
      resolve: () => undefined,
    }
    setStatus.mockImplementation(
      () =>
        new Promise<StatusFoodRunPayload | null>((resolve) => {
          answer.resolve = resolve
        }),
    )
    await renderPage()

    const deliver = screen.getByTestId('food-run-deliver')
    await userEvent.click(deliver)
    expect(deliver).toBeDisabled()
    await userEvent.click(deliver, { pointerEventsCheck: 0 })
    answer.resolve(nothingToSettle)
    await flushPromises()

    expect(setStatus).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('food-run-deliver')).not.toBeDisabled()
  })

  describe('on a phone', () => {
    // jsdom's window is 1024px wide, so these specs narrow it to a phone's, below Vuetify's sm breakpoint.
    const jsdomWidth = window.innerWidth
    const setWindowWidth = (width: number) => {
      Object.defineProperty(window, 'innerWidth', {
        value: width,
        configurable: true,
      })
    }

    beforeEach(() => {
      setWindowWidth(400)
    })

    afterEach(() => {
      setWindowWidth(jsdomWidth)
    })

    it('keeps the host actions in one menu and print as a button', async () => {
      get.mockResolvedValue(createRun({ canManage: true }))
      await renderPage()

      expect(screen.queryByTestId('food-run-edit')).toBeNull()
      expect(screen.getByTestId('food-run-print')).toBeInTheDocument()
      await userEvent.click(screen.getByTestId('food-run-actions'))
      expect(await screen.findByTestId('food-run-edit')).toBeVisible()
      expect(screen.getByTestId('food-run-cancel')).toBeVisible()
      await userEvent.click(screen.getByTestId('food-run-send'))

      const sendDialog = within(await screen.findByRole('dialog'))
      expect(sendDialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        `${detail}.sendWarning`,
      )
      expect(setStatus).not.toHaveBeenCalled()
    })

    it('shows no menu to a participant who manages nothing', async () => {
      await renderPage()

      expect(screen.queryByTestId('food-run-actions')).toBeNull()
      expect(screen.getByTestId('food-run-print')).toBeInTheDocument()
    })
  })

  describe('leaving with unsaved dishes', () => {
    const leaveGuard = () => {
      const call = vi.mocked(onBeforeRouteLeave).mock.lastCall as
        [() => boolean] | undefined
      return call?.[0] ?? (() => true)
    }

    it('leaves without asking while the dishes are saved', async () => {
      await renderPage()
      const confirm = vi.spyOn(window, 'confirm')

      expect(leaveGuard()()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()
    })

    it('asks before leaving a changed choice of dishes', async () => {
      await renderPage()
      await userEvent.click(screen.getAllByTestId('food-run-quantity-more')[1])
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

      expect(leaveGuard()()).toBe(false)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(
        'pages.foodRuns.join.leaveConfirm',
      )
      confirm.mockRestore()
    })

    it('lets the browser ask before closing with a changed choice', async () => {
      await renderPage()

      const clean = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(clean)
      expect(clean.defaultPrevented).toBe(false)

      await userEvent.click(screen.getAllByTestId('food-run-quantity-more')[1])
      const edited = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(edited)
      expect(edited.defaultPrevented).toBe(true)
    })

    it('leaves without asking once the changed dishes are saved', async () => {
      await renderPage()
      const [margherita] = screen.getAllByTestId('food-run-join-row')
      await userEvent.click(
        within(margherita).getByTestId('food-run-quantity-more'),
      )
      // The reload after the save brings the two Margheritas back as the own lines.
      get.mockResolvedValue(
        createRun({
          people: [bob, { ...own, lines: [{ ...own.lines[0], quantity: 2 }] }],
        }),
      )
      await userEvent.click(screen.getByTestId('food-run-join-save'))
      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2)
      })
      await flushPromises()
      const confirm = vi.spyOn(window, 'confirm')

      expect(leaveGuard()()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()
    })

    it('leaves without asking after the deadline, when nothing can be saved', async () => {
      get.mockResolvedValue(createRun({ deadline: '2020-11-24T19:00:00.000Z' }))
      await renderPage()
      const confirm = vi.spyOn(window, 'confirm')

      expect(leaveGuard()()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()
    })
  })

  describe('restaurant', () => {
    const luigi = { id: 2, name: 'Luigi', phone: '0123 45' }

    it('shows the restaurant with its phone as a call link and offers to save back', async () => {
      get.mockResolvedValue(createRun({ canManage: true, restaurant: luigi }))
      await renderPage()

      expect(screen.getByTestId('food-run-restaurant')).toHaveTextContent(
        'Luigi',
      )
      expect(screen.getByTestId('food-run-restaurant-phone')).toHaveAttribute(
        'href',
        'tel:0123 45',
      )
      expect(screen.getByTestId('food-run-restaurant-save-back')).toBeEnabled()
      expect(screen.queryByTestId('food-run-restaurant-save')).toBeNull()
    })

    it('shows no phone link for a restaurant without a phone', async () => {
      get.mockResolvedValue(
        createRun({
          canManage: true,
          restaurant: { ...luigi, phone: null },
        }),
      )
      await renderPage()

      expect(screen.getByTestId('food-run-restaurant')).toBeInTheDocument()
      expect(screen.queryByTestId('food-run-restaurant-phone')).toBeNull()
    })

    it('offers to save a run without a restaurant as one', async () => {
      get.mockResolvedValue(createRun({ canManage: true }))
      await renderPage()

      expect(screen.getByTestId('food-run-restaurant-save')).toBeEnabled()
      expect(screen.queryByTestId('food-run-restaurant')).toBeNull()
      expect(screen.queryByTestId('food-run-restaurant-save-back')).toBeNull()
    })

    it('disables both saves for an empty menu', async () => {
      get.mockResolvedValue(createRun({ canManage: true, menu: [] }))
      const view = await renderPage()
      expect(screen.getByTestId('food-run-restaurant-save')).toBeDisabled()
      view.unmount()

      get.mockResolvedValue(
        createRun({ canManage: true, menu: [], restaurant: luigi }),
      )
      await renderPage()
      expect(screen.getByTestId('food-run-restaurant-save-back')).toBeDisabled()
    })

    it('offers no save without foodRunsRestaurantSave or canManage', async () => {
      canSaveRestaurant.value = false
      get.mockResolvedValue(createRun({ canManage: true }))
      const view = await renderPage()
      expect(screen.queryByTestId('food-run-restaurant-save')).toBeNull()
      expect(screen.queryByTestId('food-run-restaurant-save-back')).toBeNull()
      view.unmount()

      canSaveRestaurant.value = true
      get.mockResolvedValue(createRun({ canManage: false }))
      await renderPage()
      expect(screen.queryByTestId('food-run-restaurant-save')).toBeNull()
    })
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

  describe('after a cancel', () => {
    const cancel = async () => {
      await userEvent.click(screen.getByTestId('food-run-cancel'))
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.click(
        dialog.getByRole('button', { name: `${detail}.cancel` }),
      )
      await flushPromises()
    }

    const toSettle: StatusFoodRunPayload = {
      cashToHandBack: [
        { userId: 4, displayName: 'Bob', amount: 1100 },
        { userId: 6, displayName: 'Eve', amount: 950 },
      ],
      hostTopUp: 730,
    }

    it('shows the host whom to pay back and what to top up until closed', async () => {
      get.mockResolvedValue(
        createRun({
          canManage: true,
          status: FoodRunStatus.ORDERED,
          host: { id: ownUserId, displayName: 'Zoe' },
        }),
      )
      setStatus.mockResolvedValue(toSettle)
      await renderPage()
      await cancel()

      const t = vi.mocked(useI18n().t)
      expect(t).toHaveBeenCalledWith(`${settled}.handBackOwn`)
      expect(
        screen.getByTestId('food-run-settlement-hand-back'),
      ).toHaveTextContent(`${settled}.handBackOwn`)
      expect(
        screen
          .getAllByTestId('food-run-settlement-share')
          .map((share) => share.textContent.trim()),
      ).toEqual(['Bob: currency 11', 'Eve: currency 9.5'])
      expect(t).toHaveBeenCalledWith(`${settled}.topUpOwn`, {
        amount: 'currency 7.3',
      })
      expect(
        screen.getByTestId('food-run-settlement-top-up'),
      ).toHaveTextContent(`${settled}.topUpOwn`)

      // The canceled run comes back through the live updates, and the message stays until its close.
      get.mockResolvedValue(
        createRun({ canManage: true, status: FoodRunStatus.CANCELED }),
      )
      setLiveUpdatesConnected(true)
      publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)
      await flushPromises()
      const message = screen.getByTestId('food-run-settlement')
      expect(message).toBeInTheDocument()

      await userEvent.click(within(message).getByRole('button'))
      expect(screen.queryByTestId('food-run-settlement')).toBeNull()
    })

    it('names the host to the staff who canceled', async () => {
      get.mockResolvedValue(
        createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
      )
      setStatus.mockResolvedValue(toSettle)
      await renderPage()
      await cancel()

      const t = vi.mocked(useI18n().t)
      expect(t).toHaveBeenCalledWith(`${settled}.handBackHost`, {
        host: 'Gordon',
      })
      expect(t).toHaveBeenCalledWith(`${settled}.topUpHost`, {
        amount: 'currency 7.3',
        host: 'Gordon',
      })
    })

    it('says the host is gone when the run has none', async () => {
      get.mockResolvedValue(
        createRun({
          canManage: true,
          status: FoodRunStatus.ORDERED,
          host: null,
        }),
      )
      setStatus.mockResolvedValue({ ...toSettle, hostTopUp: 0 })
      await renderPage()
      await cancel()

      expect(
        screen.getByTestId('food-run-settlement-hand-back'),
      ).toHaveTextContent(`${settled}.handBackNoHost`)
      expect(screen.queryByTestId('food-run-settlement-top-up')).toBeNull()
    })

    it('shows no message when nothing is left to settle or the cancel failed', async () => {
      get.mockResolvedValue(
        createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
      )
      const view = await renderPage()
      await cancel()
      expect(screen.queryByTestId('food-run-settlement')).toBeNull()
      view.unmount()

      setStatus.mockResolvedValue(null)
      await renderPage()
      await cancel()
      expect(screen.queryByTestId('food-run-settlement')).toBeNull()
    })
  })

  it('marks a cash payer paid', async () => {
    get.mockResolvedValue(
      createRun({ canManage: true, status: FoodRunStatus.ORDERED }),
    )
    await renderPage()

    const [bobRow] = screen.getAllByTestId('food-run-person')
    await userEvent.click(within(bobRow).getByTestId('food-run-mark-paid'))

    expect(setPaid).toHaveBeenCalledWith(5, bob.userId, {
      paid: true,
      payment: FoodRunPayment.CASH,
      share: 1100,
    })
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

  describe('the shared menu', () => {
    const menu = [
      { id: 11, name: 'Margherita', price: 950, addedByUserId: ownUserId },
      { id: 12, name: 'Salami', price: 1100, addedByUserId: 4 },
      { id: 13, name: 'Tonno', price: 1200, addedByUserId: null },
    ]

    const changeButtons = (testId: string) =>
      screen
        .getAllByTestId('food-run-join-row')
        .map((row) => within(row).queryByTestId(testId) !== null)

    it('offers the add button only while the run accepts lines', async () => {
      get.mockResolvedValue(createRun({ menu }))
      const view = await renderPage()
      expect(screen.getByTestId('food-run-menu-add-own')).toBeInTheDocument()
      view.unmount()

      get.mockResolvedValue(
        createRun({ menu, deadline: '2020-11-24T19:00:00.000Z' }),
      )
      await renderPage()
      expect(screen.queryByTestId('food-run-menu-add-own')).toBeNull()
    })

    it('offers no add button on a full menu', async () => {
      const full = Array.from({ length: FOOD_RUN_MENU_MAX_ITEMS }, (_, id) => ({
        id: id + 1,
        name: `Dish ${id}`,
        price: 100,
        addedByUserId: null,
      }))
      get.mockResolvedValue(createRun({ menu: full }))
      await renderPage()

      expect(screen.queryByTestId('food-run-menu-add-own')).toBeNull()
    })

    it('lets an adder change only their own dishes', async () => {
      // Nobody ordered a dish, so the remove button follows the adder alone.
      get.mockResolvedValue(createRun({ menu, people: [] }))
      await renderPage()

      expect(changeButtons('food-run-menu-item-edit')).toEqual([
        true,
        false,
        false,
      ])
      expect(changeButtons('food-run-menu-item-remove')).toEqual([
        true,
        false,
        false,
      ])
    })

    it('lets a manager change every dish while the run is open', async () => {
      get.mockResolvedValue(
        createRun({
          menu,
          canManage: true,
          deadline: '2020-11-24T19:00:00.000Z',
        }),
      )
      await renderPage()

      expect(changeButtons('food-run-menu-item-edit')).toEqual([
        true,
        true,
        true,
      ])
      // The deadline passed, so nobody adds a dish any more.
      expect(screen.queryByTestId('food-run-menu-add-own')).toBeNull()
    })

    it.each([FoodRunStatus.ORDERED, FoodRunStatus.CANCELED])(
      'offers a manager no change of a dish once the run is %s',
      async (status) => {
        get.mockResolvedValue(createRun({ menu, canManage: true, status }))
        await renderPage()

        // The join form, which lists the dishes with their icons, shows only while the run is open.
        expect(screen.queryAllByTestId('food-run-menu-item-edit')).toEqual([])
        expect(screen.queryAllByTestId('food-run-menu-item-remove')).toEqual([])
      },
    )

    it('offers an adder no change of their dish after the deadline', async () => {
      get.mockResolvedValue(
        createRun({ menu, deadline: '2020-11-24T19:00:00.000Z' }),
      )
      await renderPage()

      expect(screen.getAllByTestId('food-run-join-row')).toHaveLength(3)
      expect(screen.queryAllByTestId('food-run-menu-item-edit')).toEqual([])
      expect(screen.queryAllByTestId('food-run-menu-item-remove')).toEqual([])
    })

    it('shows a hint for an empty menu', async () => {
      get.mockResolvedValue(createRun({ menu: [] }))
      await renderPage()

      expect(screen.getByTestId('food-run-menu-empty')).toHaveTextContent(
        'pages.foodRuns.join.emptyMenu',
      )
    })

    it('adds a dish through the dialog and reloads', async () => {
      await renderPage()

      await userEvent.click(screen.getByTestId('food-run-menu-add-own'))
      await userEvent.type(
        screen.getByLabelText('pages.foodRuns.dialog.itemName'),
        'Funghi',
      )
      await userEvent.type(
        screen.getByLabelText('pages.foodRuns.dialog.itemPrice'),
        '10',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(addMenuItem).toHaveBeenCalledWith(5, {
          name: 'Funghi',
          price: 1000,
        })
      })
      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2)
      })
    })

    it('reloads the run when the menu filled up before the add, so the add button goes', async () => {
      await renderPage()
      addMenuItem.mockResolvedValue(null)
      const full = Array.from({ length: FOOD_RUN_MENU_MAX_ITEMS }, (_, id) => ({
        id: id + 1,
        name: `Dish ${id}`,
        price: 100,
        addedByUserId: null,
      }))
      get.mockResolvedValue(createRun({ menu: full }))

      await userEvent.click(screen.getByTestId('food-run-menu-add-own'))
      await userEvent.type(
        screen.getByLabelText('pages.foodRuns.dialog.itemName'),
        'Funghi',
      )
      await userEvent.type(
        screen.getByLabelText('pages.foodRuns.dialog.itemPrice'),
        '10',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2)
      })
      expect(screen.queryByTestId('food-run-menu-add-own')).toBeNull()
      // The refused dish stays in the dialog, so the person sees what was not saved.
      expect(
        screen.getByLabelText('pages.foodRuns.dialog.itemName'),
      ).toHaveValue('Funghi')
    })

    it('reloads the run when a change of a dish is refused', async () => {
      get.mockResolvedValue(createRun({ menu }))
      await renderPage()
      editMenuItem.mockResolvedValue(false)

      await userEvent.click(screen.getByTestId('food-run-menu-item-edit'))
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2)
      })
    })

    it('changes an own dish through the dialog', async () => {
      get.mockResolvedValue(createRun({ menu }))
      await renderPage()

      await userEvent.click(screen.getByTestId('food-run-menu-item-edit'))
      await userEvent.clear(
        screen.getByLabelText('pages.foodRuns.dialog.itemPrice'),
      )
      await userEvent.type(
        screen.getByLabelText('pages.foodRuns.dialog.itemPrice'),
        '11',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      await waitFor(() => {
        expect(editMenuItem).toHaveBeenCalledWith(5, 11, {
          name: 'Margherita',
          price: 1100,
        })
      })
    })

    it('offers no removal of a dish someone ordered, which the server refuses', async () => {
      // Zoe ordered her own Margherita and Bob the Salami.
      get.mockResolvedValue(createRun({ menu, canManage: true }))
      await renderPage()

      expect(changeButtons('food-run-menu-item-edit')).toEqual([
        true,
        true,
        true,
      ])
      expect(changeButtons('food-run-menu-item-remove')).toEqual([
        false,
        false,
        true,
      ])
    })

    it('removes a dish after a confirmation that names it', async () => {
      // Nobody ordered a dish, so each may be removed.
      get.mockResolvedValue(createRun({ menu, people: [] }))
      await renderPage()

      await userEvent.click(screen.getByTestId('food-run-menu-item-remove'))
      expect(removeMenuItem).not.toHaveBeenCalled()
      const dialog = within(await screen.findByRole('dialog'))
      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.foodRuns.join.removeDishWarning {"name":"Margherita"}',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.delete' }))

      await waitFor(() => {
        expect(removeMenuItem).toHaveBeenCalledWith(5, 11)
      })
      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2)
      })
    })
  })
})
