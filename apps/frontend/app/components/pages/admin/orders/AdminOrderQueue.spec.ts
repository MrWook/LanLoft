// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, type Ref } from 'vue'
import { fireEvent, screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  ADMIN_ORDERS_PAGE_SIZE,
  type AdminOrderEntry,
  type AdminOrderListPayload,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import {
  OrderLineKind,
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import AdminOrderQueue from './AdminOrderQueue.vue'

const api = vi.hoisted(() => ({
  apiList: vi.fn(),
  apiUpdateStatus: vi.fn(),
  apiSetPaid: vi.fn(),
  apiSetLocked: vi.fn(),
  apiLockOpen: vi.fn(),
  apiRemove: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/admin/useOrdersAdmin', async (importOriginal) => {
  const { default: useOrdersAdmin } =
    await importOriginal<
      typeof import('~/composables/pages/admin/useOrdersAdmin')
    >()
  return { default: () => ({ ...useOrdersAdmin(), ...api }) }
})

const { ORDERED, READY, DONE, REJECTED, CANCELED } = OrderStatus

const createOrder = (
  id: number,
  overrides: Partial<AdminOrderEntry> = {},
): AdminOrderEntry => ({
  id,
  userId: 3,
  username: 'anna',
  status: ORDERED,
  isLocked: false,
  isPaid: false,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Bar',
  total: 250,
  createdAt: '2019-11-22T12:40:00.000Z',
  statusChangedAt: '2019-11-22T12:40:00.000Z',
  handedOutAt: null,
  charged: 0,
  lines: [
    {
      id: id * 10,
      kind: OrderLineKind.ITEM,
      itemId: 1,
      itemGroupId: null,
      name: 'Cola',
      price: 250,
      quantity: 1,
      contents: null,
    },
  ],
  ...overrides,
})

// the open orders, the oldest first, as the route sends them
const openOrders = [
  createOrder(4, { username: 'anna', status: ORDERED }),
  createOrder(5, { username: 'ben', status: READY, isLocked: true }),
  createOrder(6, { username: 'carl', status: ORDERED, isLocked: true }),
  createOrder(7, { username: 'dora', status: ORDERED }),
]
// the closed orders, the newest first
const closedOrders = [
  createOrder(3, { username: 'erik', status: DONE, isPaid: true }),
  createOrder(2, { username: 'fiona', status: REJECTED }),
  createOrder(1, { username: 'gero', status: CANCELED }),
]

// A page as the route sends it: by default all the orders given, and the lockable ones among them
const listOf = (
  orders: AdminOrderEntry[],
  overrides: Partial<AdminOrderListPayload> = {},
): AdminOrderListPayload => ({
  orders,
  total: orders.length,
  lockable: orders.filter(
    (order) => order.status === ORDERED && !order.isLocked,
  ).length,
  ...overrides,
})

// The route filters the scope by the status, the lockable orders are those of the whole queue
const serve = (scope: OrderScope, _page: number, status?: OrderStatus) => {
  const orders = scope === OrderScope.OPEN ? openOrders : closedOrders
  return listOf(
    orders.filter((order) => status === undefined || order.status === status),
    { lockable: listOf(openOrders).lockable },
  )
}

const permissions = [
  'ordersAdminList',
  'ordersAdminUpdate',
  'ordersAdminRemove',
] as const

const renderQueue = () => renderAsyncComponent(AdminOrderQueue)

// A request that stays open until the spec ends it
const holdRequest = <Response>() => {
  let finish: (response: Response) => void = () => undefined
  const request = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { request, finish }
}

const orderIds = () =>
  screen
    .queryAllByTestId('admin-order')
    .map((order) => within(order).getByTestId('widget-header-text').textContent)
    .map((text) => text.trim())
const order = (id: number) => {
  const card = screen
    .getAllByTestId('admin-order')
    .find(
      (candidate) =>
        within(candidate)
          .getByTestId('widget-header-text')
          .textContent.trim() === `#${id}`,
    )
  if (!card) {
    throw new Error(`no order #${id}`)
  }
  return within(card)
}
const switchOf = (id: number, name: 'paid' | 'locked') =>
  within(order(id).getByTestId(`admin-order-${name}`)).getByRole('checkbox')
const confirmDialog = async () => within(await screen.findByRole('dialog'))
const confirm = async (name: string) => {
  const dialog = await confirmDialog()
  await userEvent.click(dialog.getByRole('button', { name }))
  await flushPromises()
}

describe('AdminOrderQueue', () => {
  beforeEach(() => {
    grantPermissions(...permissions)
    // the route sends the orders of the scope and the status asked for
    api.apiList.mockReset().mockImplementation(serve)
    api.apiUpdateStatus.mockReset().mockResolvedValue({ cashToHandBack: 0 })
    api.apiSetPaid.mockReset().mockResolvedValue({})
    api.apiSetLocked.mockReset().mockResolvedValue({})
    api.apiLockOpen.mockReset().mockResolvedValue({ locked: 2 })
    api.apiRemove.mockReset().mockResolvedValue({ cashToHandBack: 0 })
  })

  describe('loading', () => {
    it('should load the open orders first and show them in the order the route sent them', async () => {
      await renderQueue()

      expect(api.apiList).toHaveBeenCalledExactlyOnceWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
    })

    it('should say there are no orders without any', async () => {
      api.apiList.mockResolvedValue(listOf([]))

      await renderQueue()

      expect(screen.getByTestId('admin-orders-empty')).toHaveTextContent(
        'pages.ordersAdmin.queue.empty',
      )
    })

    it('should say so when the orders could not be loaded, not that there are none', async () => {
      api.apiList.mockResolvedValue(null)

      await renderQueue()

      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()
    })

    it('should load the orders again with the retry and show them', async () => {
      api.apiList.mockResolvedValueOnce(null)
      await renderQueue()

      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(api.apiList).toHaveBeenCalledTimes(2)
      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })

    it('should say that there are no orders once a retry finds none', async () => {
      api.apiList.mockResolvedValueOnce(null).mockResolvedValue(listOf([]))
      await renderQueue()

      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
      expect(screen.getByTestId('admin-orders-empty')).toBeInTheDocument()
    })

    describe('hydrated after a load that failed on the server', () => {
      // The browser takes over the null of the server's render without running the handler, which runs only on a
      // refresh
      beforeEach(() => {
        vi.stubGlobal(
          'useAsyncData',
          vi.fn((_key: string, handler: () => Promise<unknown>) => {
            const data = ref<unknown>(null)
            const refresh = async () => {
              data.value = await handler()
            }
            return Promise.resolve({ data, status: ref('error'), refresh })
          }),
        )
      })

      it('should say the orders could not be loaded, not that there are none', async () => {
        await renderQueue()

        expect(api.apiList).not.toHaveBeenCalled()
        expect(screen.getByTestId('load-failed')).toBeInTheDocument()
        expect(
          screen.queryByTestId('admin-orders-empty'),
        ).not.toBeInTheDocument()
      })

      it('should show the orders once the retry loads them', async () => {
        await renderQueue()

        await userEvent.click(screen.getByTestId('load-failed-retry'))
        await flushPromises()

        expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
        expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
      })
    })

    it('should keep the orders shown when a reload fails', async () => {
      await renderQueue()
      api.apiList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })

    it('should load the orders again on a live update of the orders', async () => {
      await renderQueue()
      api.apiList.mockResolvedValue(listOf([createOrder(9)]))

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(api.apiList).toHaveBeenCalledTimes(2)
      expect(orderIds()).toEqual(['#9'])
    })

    it('should not load the orders again on a live update of another topic', async () => {
      await renderQueue()

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(api.apiList).toHaveBeenCalledOnce()
    })
  })

  describe('an order', () => {
    it('should show its number, time, attendee, lines, total and payment method', async () => {
      await renderQueue()

      const anna = order(4)
      expect(anna.getByTestId('admin-order-time')).toHaveTextContent(
        'dateDayTime 2019-11-22T12:40:00.000Z',
      )
      expect(anna.getByTestId('admin-order-user')).toHaveTextContent('anna')
      expect(anna.getByTestId('order-line-name')).toHaveTextContent('1× Cola')
      expect(anna.getByTestId('admin-order-total')).toHaveTextContent(
        'currency 2.5',
      )
      expect(anna.getByTestId('admin-order-payment-method')).toHaveTextContent(
        'Bar',
      )
    })

    it('should show the contents of a bundle', async () => {
      api.apiList.mockResolvedValue(
        listOf([
          createOrder(4, {
            lines: [
              {
                id: 1,
                kind: OrderLineKind.BUNDLE,
                itemId: null,
                itemGroupId: 2,
                name: 'Menü',
                price: 500,
                quantity: 2,
                contents: [{ itemId: 3, name: 'Chips', quantity: 1 }],
              },
            ],
          }),
        ]),
      )

      await renderQueue()

      expect(order(4).getByTestId('order-line-name')).toHaveTextContent(
        '2× Menü',
      )
      expect(order(4).getByTestId('order-line-content')).toHaveTextContent(
        '1× Chips',
      )
    })

    it('should show the note only when there is one', async () => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(4, { note: 'ohne Zwiebeln' }), createOrder(5)]),
      )

      await renderQueue()

      expect(order(4).getByTestId('admin-order-note')).toHaveTextContent(
        'ohne Zwiebeln',
      )
      expect(order(5).queryByTestId('admin-order-note')).not.toBeInTheDocument()
    })

    it('should show the status, a locked open order with its lock', async () => {
      await renderQueue()

      expect(order(5).getByTestId('order-status')).toHaveTextContent(
        'pages.orders.status.ready',
      )
      expect(order(5).getByTestId('order-status-locked')).toBeInTheDocument()
      expect(
        order(4).queryByTestId('order-status-locked'),
      ).not.toBeInTheDocument()
    })

    it('should name an attendee whose account is gone as a deleted user', async () => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(4, { userId: null, username: null })]),
      )

      await renderQueue()

      expect(order(4).getByTestId('admin-order-user')).toHaveTextContent(
        'pages.orders.deletedUser',
      )
    })
  })

  describe('the scope', () => {
    it('should show the open orders under open, with the open toggle on', async () => {
      await renderQueue()

      expect(screen.getByTestId('admin-orders-scope-open')).toHaveTextContent(
        'pages.ordersAdmin.queue.open',
      )
      expect(screen.getByTestId('admin-orders-scope-open')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.getByTestId('admin-orders-scope-closed')).toHaveTextContent(
        'pages.ordersAdmin.queue.closed',
      )
      expect(screen.getByTestId('admin-orders-scope-closed')).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    })

    it('should load and show the closed orders with the closed toggle', async () => {
      await renderQueue()

      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.CLOSED,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#3', '#2', '#1'])
    })

    it('should load the open orders again with the open toggle', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      await userEvent.click(screen.getByTestId('admin-orders-scope-open'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
    })

    it('should keep the closed scope on a live update', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.CLOSED,
        1,
        undefined,
        undefined,
      )
    })

    it('should show the status chips only under open', async () => {
      await renderQueue()
      expect(screen.getByTestId('admin-orders-filter')).toBeInTheDocument()

      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(
        screen.queryByTestId('admin-orders-filter'),
      ).not.toBeInTheDocument()
    })
  })

  describe('while the orders of another scope are on their way', () => {
    const toggle = async (scope: 'open' | 'closed') => {
      await userEvent.click(screen.getByTestId(`admin-orders-scope-${scope}`))
    }
    // nothing of the other scope is shown, and nothing that would change one of its orders
    const expectNoOrderShown = () => {
      expect(orderIds()).toEqual([])
      expect(
        screen.queryByTestId(/^admin-order-status-/),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-paid')).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-locked')).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-remove')).not.toBeInTheDocument()
    }

    it('should show none of the open orders under the closed toggle until the closed ones arrive', async () => {
      await renderQueue()
      const { request, finish } = holdRequest<AdminOrderListPayload>()
      api.apiList.mockReturnValueOnce(request)

      await toggle('closed')

      expectNoOrderShown()
      expect(screen.getByTestId('admin-orders-loading')).toBeInTheDocument()
      // the queue is not empty, it is not known yet
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()

      finish(listOf(closedOrders))
      await flushPromises()

      expect(orderIds()).toEqual(['#3', '#2', '#1'])
      expect(
        screen.queryByTestId('admin-orders-loading'),
      ).not.toBeInTheDocument()
    })

    it('should show none of the closed orders under the open toggle until the open ones arrive', async () => {
      await renderQueue()
      await toggle('closed')
      await flushPromises()
      const { request, finish } = holdRequest<AdminOrderListPayload>()
      api.apiList.mockReturnValueOnce(request)

      await toggle('open')

      expectNoOrderShown()
      expect(screen.getByTestId('admin-orders-loading')).toBeInTheDocument()
      // not "no orders" either, as the status chips would have said about the closed ones
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()
      expect(screen.getByTestId('admin-order-lock-open')).toBeDisabled()

      finish(listOf(openOrders))
      await flushPromises()

      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(screen.getByTestId('admin-order-lock-open')).toBeEnabled()
    })

    it('should show none of the open orders when the closed ones could not be loaded', async () => {
      await renderQueue()
      api.apiList.mockResolvedValueOnce(null)

      await toggle('closed')
      await flushPromises()

      expectNoOrderShown()
      expect(
        screen.queryByTestId('admin-orders-loading'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()
    })

    it('should show none of the closed orders when the open ones could not be loaded', async () => {
      await renderQueue()
      await toggle('closed')
      await flushPromises()
      api.apiList.mockResolvedValueOnce(null)

      await toggle('open')
      await flushPromises()

      expectNoOrderShown()
      expect(
        screen.queryByTestId('admin-orders-loading'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('admin-orders-empty')).not.toBeInTheDocument()
    })

    it('should show the orders of the scope again once a later load succeeds', async () => {
      await renderQueue()
      api.apiList.mockResolvedValueOnce(null)
      await toggle('closed')
      await flushPromises()

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(orderIds()).toEqual(['#3', '#2', '#1'])
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })

    it('should not say that the orders of the scope shown failed when only the ones of another scope did', async () => {
      await renderQueue()
      api.apiList.mockResolvedValueOnce(null)
      await toggle('closed')
      await flushPromises()

      await toggle('open')
      await flushPromises()

      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })

    it('should keep the closed orders shown when a reload of them fails', async () => {
      await renderQueue()
      await toggle('closed')
      await flushPromises()
      api.apiList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(orderIds()).toEqual(['#3', '#2', '#1'])
    })

    describe('in a queue that is opened after another one', () => {
      // Nuxt shares the data of a key between the components using it and keeps it when a load fails
      beforeEach(() => {
        const dataOfKey = new Map<string, Ref<unknown>>()
        vi.stubGlobal(
          'useAsyncData',
          vi.fn(async (key: string, handler: () => Promise<unknown>) => {
            const data = dataOfKey.get(key) ?? ref(null)
            dataOfKey.set(key, data)
            const load = async () => {
              const result = await handler()
              if (result !== null) {
                data.value = result
              }
            }
            await load()
            return { data, status: ref('success'), refresh: load }
          }),
        )
      })

      const leaveOnClosed = async () => {
        const first = await renderQueue()
        await toggle('closed')
        await flushPromises()
        first.unmount()
      }

      it('should start with the open orders', async () => {
        await leaveOnClosed()

        await renderQueue()

        expect(api.apiList).toHaveBeenLastCalledWith(
          OrderScope.OPEN,
          1,
          undefined,
          undefined,
        )
        expect(screen.getByTestId('admin-orders-scope-open')).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      })

      it('should show none of the closed orders when the open ones could not be loaded', async () => {
        await leaveOnClosed()
        api.apiList.mockResolvedValue(null)

        await renderQueue()

        expectNoOrderShown()
        expect(screen.getByTestId('load-failed')).toBeInTheDocument()
        expect(
          screen.queryByTestId('admin-orders-empty'),
        ).not.toBeInTheDocument()
      })
    })
  })

  describe('the status chips', () => {
    const chip = (status: 'ordered' | 'ready') =>
      screen.getByTestId(`admin-orders-filter-${status}`)

    it('should have ordered and ready on', async () => {
      await renderQueue()

      expect(chip('ordered')).toHaveTextContent('pages.orders.status.ordered')
      expect(chip('ordered')).toHaveAttribute('aria-checked', 'true')
      expect(chip('ready')).toHaveTextContent('pages.orders.status.ready')
      expect(chip('ready')).toHaveAttribute('aria-checked', 'true')
    })

    it('should load the ordered orders only with the ready chip off', async () => {
      await renderQueue()

      await userEvent.click(chip('ready'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        ORDERED,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#6', '#7'])
      expect(chip('ready')).toHaveAttribute('aria-checked', 'false')
    })

    it('should load the ready orders only with the ordered chip off', async () => {
      await renderQueue()

      await userEvent.click(chip('ordered'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        READY,
        undefined,
      )
      expect(orderIds()).toEqual(['#5'])
    })

    it('should load all the open orders again with the chip back on', async () => {
      await renderQueue()
      await userEvent.click(chip('ready'))
      await flushPromises()

      await userEvent.click(chip('ready'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
    })

    it('should keep the last chip on', async () => {
      await renderQueue()
      await userEvent.click(chip('ready'))
      await flushPromises()

      await userEvent.click(chip('ordered'))
      await flushPromises()

      expect(chip('ordered')).toHaveAttribute('aria-checked', 'true')
      expect(orderIds()).toEqual(['#4', '#6', '#7'])
    })
  })

  describe('the search', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    const searchFor = async (text: string) => {
      const field = within(screen.getByTestId('admin-orders-search')).getByRole(
        'textbox',
      )
      await userEvent.clear(field)
      if (text) {
        await userEvent.type(field, text)
      }
      await vi.advanceTimersByTimeAsync(400)
      await flushPromises()
    }

    it('should ask the route for the trimmed text once the counter stopped typing', async () => {
      await renderQueue()

      await searchFor('  anna ')

      expect(api.apiList).toHaveBeenCalledTimes(2)
      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        'anna',
      )
    })

    it('should start the search on the first page', async () => {
      api.apiList.mockImplementation(
        (scope: OrderScope, page: number, status?: OrderStatus) => ({
          ...serve(scope, page, status),
          total: ADMIN_ORDERS_PAGE_SIZE + 1,
        }),
      )
      await renderQueue()
      await userEvent.click(
        within(screen.getByTestId('admin-orders-pagination')).getByRole(
          'button',
          { name: /2$/ },
        ),
      )
      await flushPromises()

      await searchFor('#4')

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        '#4',
      )
    })

    it('should say that nothing matches the search', async () => {
      await renderQueue()
      api.apiList.mockResolvedValue(listOf([]))

      await searchFor('zora')

      expect(screen.getByTestId('admin-orders-empty')).toHaveTextContent(
        'pages.ordersAdmin.queue.noMatch',
      )
    })

    it('should load every order again once the search is emptied', async () => {
      await renderQueue()
      await searchFor('anna')

      await searchFor('')

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
    })
  })

  describe('the pages', () => {
    // the route counts more orders than one page holds
    const manyOrders = (total: number) =>
      api.apiList.mockImplementation(
        (scope: OrderScope, page: number, status?: OrderStatus) => ({
          ...serve(scope, page, status),
          total,
        }),
      )
    const pagination = () => screen.getByTestId('admin-orders-pagination')
    const goToPage = async (page: number) => {
      await userEvent.click(
        within(pagination()).getByRole('button', {
          name: new RegExp(`${page}$`),
        }),
      )
      await flushPromises()
    }

    it('should show no pages when the orders fit on one', async () => {
      await renderQueue()

      expect(
        screen.queryByTestId('admin-orders-pagination'),
      ).not.toBeInTheDocument()
    })

    it('should load the page chosen', async () => {
      manyOrders(ADMIN_ORDERS_PAGE_SIZE * 2 + 1)
      await renderQueue()

      await goToPage(3)

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        3,
        undefined,
        undefined,
      )
    })

    it('should keep the page on a live update', async () => {
      manyOrders(ADMIN_ORDERS_PAGE_SIZE + 1)
      await renderQueue()
      await goToPage(2)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        2,
        undefined,
        undefined,
      )
    })

    it('should start the other scope on its first page', async () => {
      manyOrders(ADMIN_ORDERS_PAGE_SIZE + 1)
      await renderQueue()
      await goToPage(2)

      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.CLOSED,
        1,
        undefined,
        undefined,
      )
      expect(api.apiList).toHaveBeenCalledTimes(3)
    })

    it('should start another status on its first page', async () => {
      manyOrders(ADMIN_ORDERS_PAGE_SIZE + 1)
      await renderQueue()
      await goToPage(2)

      await userEvent.click(screen.getByTestId('admin-orders-filter-ready'))
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        ORDERED,
        undefined,
      )
      expect(api.apiList).toHaveBeenCalledTimes(3)
    })

    it('should go back to the last page when the page shown is gone', async () => {
      manyOrders(ADMIN_ORDERS_PAGE_SIZE + 1)
      await renderQueue()
      await goToPage(2)
      // the last order of page 2 moved on meanwhile
      api.apiList.mockImplementation(
        (scope: OrderScope, page: number, status?: OrderStatus) =>
          page === 1
            ? serve(scope, page, status)
            : listOf([], { total: ADMIN_ORDERS_PAGE_SIZE }),
      )

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(api.apiList).toHaveBeenLastCalledWith(
        OrderScope.OPEN,
        1,
        undefined,
        undefined,
      )
      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
    })
  })

  describe('the status buttons', () => {
    it.each([
      [4, ['ready', 'done', 'rejected']],
      [5, ['done', 'ordered', 'rejected']],
    ])('should offer the order #%i %j', async (id, statuses) => {
      await renderQueue()

      const buttons = order(id)
        .getAllByTestId(/^admin-order-status-/)
        .map((button) => button.getAttribute('data-testid'))

      expect(buttons).toEqual(
        statuses.map((status) => `admin-order-status-${status}`),
      )
    })

    it.each([
      ['ready', 'pages.ordersAdmin.queue.to.ready'],
      ['done', 'pages.ordersAdmin.queue.to.done'],
      ['rejected', 'pages.ordersAdmin.queue.to.rejected'],
    ])('should label the button for %s', async (status, label) => {
      await renderQueue()

      expect(
        order(4).getByTestId(`admin-order-status-${status}`),
      ).toHaveTextContent(label)
    })

    it('should label the way back', async () => {
      await renderQueue()

      expect(
        order(5).getByTestId('admin-order-status-ordered'),
      ).toHaveTextContent('pages.ordersAdmin.queue.to.ordered')
    })

    it('should offer a done order the way back to ready', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(
        order(3)
          .getAllByTestId(/^admin-order-status-/)
          .map((button) => button.getAttribute('data-testid')),
      ).toEqual(['admin-order-status-ready'])
    })

    it('should label the way back of a done order', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(
        order(3).getByTestId('admin-order-status-ready'),
      ).toHaveTextContent('pages.ordersAdmin.queue.backToReady')
    })

    it('should offer a rejected and a canceled order no status', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(
        order(2).queryByTestId(/^admin-order-status-/),
      ).not.toBeInTheDocument()
      expect(
        order(1).queryByTestId(/^admin-order-status-/),
      ).not.toBeInTheDocument()
    })

    it('should set the order ready and load the orders again', async () => {
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-status-ready'))
      await flushPromises()

      expect(api.apiUpdateStatus).toHaveBeenCalledExactlyOnceWith(4, READY)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should set the order done without asking', async () => {
      await renderQueue()

      await userEvent.click(order(5).getByTestId('admin-order-status-done'))
      await flushPromises()

      expect(api.apiUpdateStatus).toHaveBeenCalledExactlyOnceWith(5, DONE)
    })

    it('should set a ready order back to ordered', async () => {
      await renderQueue()

      await userEvent.click(order(5).getByTestId('admin-order-status-ordered'))
      await flushPromises()

      expect(api.apiUpdateStatus).toHaveBeenCalledExactlyOnceWith(5, ORDERED)
    })

    it('should load the orders again when the change was refused', async () => {
      api.apiUpdateStatus.mockResolvedValue(null)
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-status-ready'))
      await flushPromises()

      // someone else may have changed the order meanwhile, so what is shown is out of date
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should ask before it rejects an order', async () => {
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-status-rejected'))

      const dialog = await confirmDialog()
      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.ordersAdmin.queue.confirmReject',
      )
      expect(api.apiUpdateStatus).not.toHaveBeenCalled()
    })

    it('should reject the order once confirmed and load the orders again', async () => {
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-status-rejected'))

      await confirm('pages.ordersAdmin.queue.to.rejected')

      expect(api.apiUpdateStatus).toHaveBeenCalledExactlyOnceWith(4, REJECTED)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should add nothing to the rejection of an order that was never handed out', async () => {
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-status-rejected'))

      const dialog = await confirmDialog()
      expect(
        dialog.queryAllByTestId('admin-order-confirm-notice'),
      ).toHaveLength(0)
    })

    describe('of an order that went back to ready after it was handed out', () => {
      const handedOutAt = '2019-11-22T12:50:00.000Z'

      it('should warn when it was handed out and what the rejection refunds', async () => {
        api.apiList.mockResolvedValue(
          listOf([
            createOrder(5, { status: READY, handedOutAt, charged: 250 }),
          ]),
        )
        await renderQueue()

        await userEvent.click(
          order(5).getByTestId('admin-order-status-rejected'),
        )

        const dialog = await confirmDialog()
        expect(
          dialog
            .getAllByTestId('admin-order-confirm-notice')
            .map((notice) => notice.textContent.trim()),
        ).toEqual([
          'pages.ordersAdmin.queue.rejectHandedOut',
          'pages.ordersAdmin.queue.rejectRefunds',
        ])
        expect(useI18n().t).toHaveBeenCalledWith(
          'pages.ordersAdmin.queue.rejectHandedOut',
          { time: `dateDayTime ${handedOutAt}` },
        )
        expect(useI18n().t).toHaveBeenCalledWith(
          'pages.ordersAdmin.queue.rejectRefunds',
          { amount: 'currency 2.5' },
        )
      })

      it('should only warn when it was handed out when it charged nothing on the balance', async () => {
        api.apiList.mockResolvedValue(
          listOf([createOrder(5, { status: READY, handedOutAt })]),
        )
        await renderQueue()

        await userEvent.click(
          order(5).getByTestId('admin-order-status-rejected'),
        )

        const dialog = await confirmDialog()
        expect(
          dialog
            .getAllByTestId('admin-order-confirm-notice')
            .map((notice) => notice.textContent.trim()),
        ).toEqual(['pages.ordersAdmin.queue.rejectHandedOut'])
      })
    })

    describe('the cash to hand back', () => {
      const reject = async () => {
        await userEvent.click(
          order(4).getByTestId('admin-order-status-rejected'),
        )
        await confirm('pages.ordersAdmin.queue.to.rejected')
      }

      it('should say so after a rejection that leaves cash to hand back', async () => {
        api.apiUpdateStatus.mockResolvedValue({ cashToHandBack: 250 })
        await renderQueue()

        await reject()

        expect(screen.getByTestId('admin-order-hand-back')).toHaveTextContent(
          'pages.ordersAdmin.queue.handBack',
        )
        expect(useI18n().t).toHaveBeenCalledWith(
          'pages.ordersAdmin.queue.handBack',
          { amount: 'currency 2.5', name: 'anna', id: 4 },
        )
      })

      it('should say in the confirmation that an order paid at the counter hands its cash back', async () => {
        api.apiList.mockResolvedValue(
          listOf([createOrder(4, { isPaid: true })]),
        )
        await renderQueue()

        await userEvent.click(
          order(4).getByTestId('admin-order-status-rejected'),
        )

        const dialog = await confirmDialog()
        expect(
          dialog
            .getAllByTestId('admin-order-confirm-notice')
            .map((notice) => notice.textContent.trim()),
        ).toEqual(['pages.ordersAdmin.queue.handsBackCash'])
        expect(useI18n().t).toHaveBeenCalledWith(
          'pages.ordersAdmin.queue.handsBackCash',
          { amount: 'currency 2.5' },
        )
      })

      it('should show nothing when there is no cash to hand back', async () => {
        await renderQueue()

        await reject()

        expect(screen.queryByTestId('admin-order-hand-back')).toBeNull()
      })

      it('should keep the message over a reload of the orders', async () => {
        api.apiUpdateStatus.mockResolvedValue({ cashToHandBack: 250 })
        await renderQueue()
        await reject()

        publishLiveUpdate(LiveUpdateTopic.ORDERS)
        await flushPromises()

        expect(screen.getByTestId('admin-order-hand-back')).toBeInTheDocument()
      })

      it('should close the message once the counter dismisses it', async () => {
        api.apiUpdateStatus.mockResolvedValue({ cashToHandBack: 250 })
        await renderQueue()
        await reject()

        await userEvent.click(
          within(screen.getByTestId('admin-order-hand-back')).getByRole(
            'button',
          ),
        )

        expect(screen.queryByTestId('admin-order-hand-back')).toBeNull()
      })
    })

    it('should not reject the order when the confirmation is canceled', async () => {
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-status-rejected'))

      await confirm('form.cancel')

      expect(api.apiUpdateStatus).not.toHaveBeenCalled()
      expect(api.apiList).toHaveBeenCalledOnce()
    })
  })

  describe('while a change is on its way', () => {
    // the request of the first change, which stays open until the spec ends it
    const holdStatusChange = () => {
      const { request, finish } = holdRequest<unknown>()
      api.apiUpdateStatus.mockReturnValueOnce(request)
      return finish
    }

    it('should send a second click on the same button only once', async () => {
      // the second request would be refused as a change that is no change, with an error toast
      const finish = holdStatusChange()
      await renderQueue()
      const ready = order(4).getByTestId('admin-order-status-ready')

      // both clicks come before the page rendered anything new
      await fireEvent.click(ready)
      await fireEvent.click(ready)
      finish({})
      await flushPromises()

      expect(api.apiUpdateStatus).toHaveBeenCalledExactlyOnceWith(4, READY)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should send the change of another order meanwhile', async () => {
      const finish = holdStatusChange()
      await renderQueue()

      await fireEvent.click(order(4).getByTestId('admin-order-status-ready'))
      await fireEvent.click(order(7).getByTestId('admin-order-status-done'))
      finish({})
      await flushPromises()

      expect(api.apiUpdateStatus).toHaveBeenCalledTimes(2)
      expect(api.apiUpdateStatus).toHaveBeenCalledWith(4, READY)
      expect(api.apiUpdateStatus).toHaveBeenCalledWith(7, DONE)
    })

    it('should send a second toggle of the paid switch only once', async () => {
      const { request, finish } = holdRequest<unknown>()
      api.apiSetPaid.mockReturnValueOnce(request)
      await renderQueue()

      await fireEvent.click(switchOf(4, 'paid'))
      await fireEvent.click(switchOf(4, 'paid'))
      finish({})
      await flushPromises()

      expect(api.apiSetPaid).toHaveBeenCalledExactlyOnceWith(4, true)
    })

    it('should disable the controls of the order and the lock button until the change is over', async () => {
      const finish = holdStatusChange()
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-status-ready'))

      expect(switchOf(4, 'paid')).toBeDisabled()
      expect(switchOf(4, 'locked')).toBeDisabled()
      expect(order(4).getByTestId('admin-order-remove')).toBeDisabled()
      for (const button of order(4).getAllByTestId(/^admin-order-status-/)) {
        expect(button).toBeDisabled()
      }
      expect(screen.getByTestId('admin-order-lock-open')).toBeDisabled()
      // the other orders stay free
      for (const id of [5, 6, 7]) {
        expect(switchOf(id, 'paid')).toBeEnabled()
        expect(order(id).getByTestId('admin-order-remove')).toBeEnabled()
      }

      finish({})
      await flushPromises()

      expect(switchOf(4, 'paid')).toBeEnabled()
      expect(switchOf(4, 'locked')).toBeEnabled()
      expect(order(4).getByTestId('admin-order-remove')).toBeEnabled()
      expect(order(4).getByTestId('admin-order-status-ready')).toBeEnabled()
      expect(screen.getByTestId('admin-order-lock-open')).toBeEnabled()
    })

    it('should disable the controls of the order while a rejection that was confirmed runs', async () => {
      const finish = holdStatusChange()
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-status-rejected'))

      await confirm('pages.ordersAdmin.queue.to.rejected')

      expect(order(4).getByTestId('admin-order-remove')).toBeDisabled()
      expect(order(5).getByTestId('admin-order-remove')).toBeEnabled()
      finish({})
      await flushPromises()
      expect(order(4).getByTestId('admin-order-remove')).toBeEnabled()
    })

    it('should disable every order while the open orders are locked', async () => {
      const { request, finish } = holdRequest<unknown>()
      api.apiLockOpen.mockReturnValueOnce(request)
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-order-lock-open'))

      await confirm('pages.ordersAdmin.queue.lockOpen')

      for (const id of [4, 5, 6, 7]) {
        expect(order(id).getByTestId('admin-order-remove')).toBeDisabled()
      }
      finish({})
      await flushPromises()
      expect(order(5).getByTestId('admin-order-remove')).toBeEnabled()
    })

    it('should send a change again once the request is over, also a refused one', async () => {
      const finish = holdStatusChange()
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-status-ready'))

      finish(null)
      await flushPromises()
      await userEvent.click(order(4).getByTestId('admin-order-status-ready'))

      expect(api.apiUpdateStatus).toHaveBeenCalledTimes(2)
    })
  })

  describe('the paid and the locked switch', () => {
    it('should show the state of the order', async () => {
      await renderQueue()

      expect(switchOf(4, 'paid')).not.toBeChecked()
      expect(switchOf(4, 'locked')).not.toBeChecked()
      expect(switchOf(5, 'locked')).toBeChecked()
    })

    it('should label the switches', async () => {
      await renderQueue()

      expect(order(4).getByTestId('admin-order-paid')).toHaveTextContent(
        'pages.ordersAdmin.queue.paid',
      )
      expect(order(4).getByTestId('admin-order-locked')).toHaveTextContent(
        'pages.ordersAdmin.queue.locked',
      )
    })

    it('should set the order paid and load the orders again', async () => {
      await renderQueue()

      await userEvent.click(switchOf(4, 'paid'))
      await flushPromises()

      expect(api.apiSetPaid).toHaveBeenCalledExactlyOnceWith(4, true)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should set a paid order unpaid', async () => {
      api.apiList.mockResolvedValue(listOf([createOrder(4, { isPaid: true })]))
      await renderQueue()

      await userEvent.click(switchOf(4, 'paid'))
      await flushPromises()

      expect(api.apiSetPaid).toHaveBeenCalledExactlyOnceWith(4, false)
    })

    it('should lock the order and load the orders again', async () => {
      await renderQueue()

      await userEvent.click(switchOf(4, 'locked'))
      await flushPromises()

      expect(api.apiSetLocked).toHaveBeenCalledExactlyOnceWith(4, true)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should unlock a locked order', async () => {
      await renderQueue()

      await userEvent.click(switchOf(5, 'locked'))
      await flushPromises()

      expect(api.apiSetLocked).toHaveBeenCalledExactlyOnceWith(5, false)
    })

    it('should show the switch as the orders are after a refused change', async () => {
      api.apiSetPaid.mockResolvedValue(null)
      await renderQueue()

      await userEvent.click(switchOf(4, 'paid'))
      await flushPromises()

      expect(switchOf(4, 'paid')).not.toBeChecked()
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should offer the switches on a closed order as well', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(switchOf(3, 'paid')).toBeChecked()
      expect(switchOf(2, 'locked')).not.toBeChecked()
    })
  })

  // the attendee's cancel keeps paid as the mark of the cash the counter owes
  describe('a canceled order paid at the counter', () => {
    it('should say that its cash is still to hand back', async () => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(1, { status: CANCELED, isPaid: true })]),
      )
      await renderQueue()

      expect(order(1).getByTestId('admin-order-cash-owed')).toHaveTextContent(
        'pages.ordersAdmin.queue.cashOwed',
      )
    })

    it.each([
      ['an unpaid canceled order', CANCELED, false, 0],
      ['a canceled order of a deleted user still charged', CANCELED, true, 250],
      ['a paid done order', DONE, true, 0],
    ])('should say nothing for %s', async (_name, status, isPaid, charged) => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(1, { status, isPaid, charged })]),
      )
      await renderQueue()

      expect(order(1).queryByTestId('admin-order-cash-owed')).toBeNull()
    })
  })

  describe('delete', () => {
    it('should offer a delete button on every order', async () => {
      await renderQueue()

      expect(screen.getAllByTestId('admin-order-remove')).toHaveLength(4)
    })

    // a red delete with its text next to Reject was taken for the rejection
    it('should offer the delete as a plain icon named for screen readers', async () => {
      await renderQueue()

      const remove = order(4).getByTestId('admin-order-remove')
      expect(remove).toHaveAccessibleName('form.delete')
      expect(remove).not.toHaveTextContent('form.delete')
      expect(remove).not.toHaveClass('text-error')
    })

    it('should ask before it deletes an order', async () => {
      await renderQueue()

      await userEvent.click(order(4).getByTestId('admin-order-remove'))

      const dialog = await confirmDialog()
      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'dialog.confirm.textNamed',
      )
      expect(api.apiRemove).not.toHaveBeenCalled()
    })

    it('should say that a plain delete keeps the payment of a handed-out order charged on the balance', async () => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(3, { status: DONE, isPaid: true, charged: 250 })]),
      )
      await renderQueue()

      await userEvent.click(order(3).getByTestId('admin-order-remove'))

      const dialog = await confirmDialog()
      expect(
        dialog
          .getAllByTestId('admin-order-confirm-notice')
          .map((notice) => notice.textContent.trim()),
      ).toEqual(['pages.ordersAdmin.queue.removeKeepsPayment'])
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.ordersAdmin.queue.removeKeepsPayment',
        { amount: 'currency 2.5' },
      )
    })

    it.each([
      ['an open order charged on the balance', READY, 250],
      ['a handed-out order paid otherwise', DONE, 0],
    ])(
      'should add nothing to the delete of %s',
      async (_name, status, charged) => {
        api.apiList.mockResolvedValue(
          listOf([createOrder(3, { status, charged })]),
        )
        await renderQueue()

        await userEvent.click(order(3).getByTestId('admin-order-remove'))

        const dialog = await confirmDialog()
        expect(
          dialog.queryAllByTestId('admin-order-confirm-notice'),
        ).toHaveLength(0)
      },
    )

    it.each([
      ['an open order', READY],
      ['a canceled order', CANCELED],
    ])(
      'should say that the delete of %s paid at the counter hands its cash back',
      async (_name, status) => {
        api.apiList.mockResolvedValue(
          listOf([createOrder(3, { status, isPaid: true })]),
        )
        await renderQueue()

        await userEvent.click(order(3).getByTestId('admin-order-remove'))

        const dialog = await confirmDialog()
        expect(
          dialog
            .getAllByTestId('admin-order-confirm-notice')
            .map((notice) => notice.textContent.trim()),
        ).toEqual(['pages.ordersAdmin.queue.handsBackCash'])
      },
    )

    it('should say so after a delete that leaves cash to hand back', async () => {
      api.apiRemove.mockResolvedValue({ cashToHandBack: 250 })
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-remove'))

      await confirm('form.delete')

      expect(screen.getByTestId('admin-order-hand-back')).toHaveTextContent(
        'pages.ordersAdmin.queue.handBack',
      )
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.ordersAdmin.queue.handBack',
        { amount: 'currency 2.5', name: 'anna', id: 4 },
      )
    })

    it('should delete the order once confirmed and load the orders again', async () => {
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-remove'))

      await confirm('form.delete')

      expect(api.apiRemove).toHaveBeenCalledExactlyOnceWith(4)
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should not delete the order when the confirmation is canceled', async () => {
      await renderQueue()
      await userEvent.click(order(4).getByTestId('admin-order-remove'))

      await confirm('form.cancel')

      expect(api.apiRemove).not.toHaveBeenCalled()
    })

    it('should offer a delete button on a closed order', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(screen.getAllByTestId('admin-order-remove')).toHaveLength(3)
    })
  })

  describe('lock open orders', () => {
    it('should ask before it locks, naming the unlocked ordered orders', async () => {
      await renderQueue()

      await userEvent.click(screen.getByTestId('admin-order-lock-open'))

      const dialog = await confirmDialog()
      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.ordersAdmin.queue.confirmLockOpen',
      )
      // #4 and #7 are ordered and unlocked, #5 is ready and #6 is locked
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.ordersAdmin.queue.confirmLockOpen',
        { count: 2 },
      )
      expect(api.apiLockOpen).not.toHaveBeenCalled()
    })

    it('should name the orders the status chips hide as well', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-orders-filter-ordered'))

      await userEvent.click(screen.getByTestId('admin-order-lock-open'))

      // the backend locks all of them, whatever the chips show
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.ordersAdmin.queue.confirmLockOpen',
        { count: 2 },
      )
    })

    it('should lock once confirmed and load the orders again', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-order-lock-open'))

      await confirm('pages.ordersAdmin.queue.lockOpen')

      expect(api.apiLockOpen).toHaveBeenCalledOnce()
      expect(api.apiList).toHaveBeenCalledTimes(2)
    })

    it('should not lock when the confirmation is canceled', async () => {
      await renderQueue()
      await userEvent.click(screen.getByTestId('admin-order-lock-open'))

      await confirm('form.cancel')

      expect(api.apiLockOpen).not.toHaveBeenCalled()
    })

    it('should be labeled', async () => {
      await renderQueue()

      expect(screen.getByTestId('admin-order-lock-open')).toHaveTextContent(
        'pages.ordersAdmin.queue.lockOpen',
      )
    })

    it('should be disabled when no order is left to lock', async () => {
      api.apiList.mockResolvedValue(
        listOf([
          createOrder(5, { status: READY }),
          createOrder(6, { isLocked: true }),
        ]),
      )

      await renderQueue()

      expect(screen.getByTestId('admin-order-lock-open')).toBeDisabled()
    })

    it('should not be there under closed', async () => {
      await renderQueue()

      await userEvent.click(screen.getByTestId('admin-orders-scope-closed'))
      await flushPromises()

      expect(
        screen.queryByTestId('admin-order-lock-open'),
      ).not.toBeInTheDocument()
    })
  })

  describe('without the permission to update orders', () => {
    beforeEach(() => {
      grantPermissions('ordersAdminList', 'ordersAdminRemove')
    })

    it('should show the orders without status buttons, switches and the lock button', async () => {
      await renderQueue()

      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(
        screen.queryByTestId(/^admin-order-status-/),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-paid')).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-locked')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('admin-order-lock-open'),
      ).not.toBeInTheDocument()
    })

    it('should still show whether an order is paid', async () => {
      api.apiList.mockResolvedValue(
        listOf([createOrder(4, { isPaid: true }), createOrder(5)]),
      )

      await renderQueue()

      expect(order(4).getByTestId('admin-order-paid-state')).toHaveTextContent(
        'pages.ordersAdmin.queue.paid',
      )
      expect(
        order(5).queryByTestId('admin-order-paid-state'),
      ).not.toBeInTheDocument()
    })
  })

  describe('without the permission to remove orders', () => {
    it('should show no delete button', async () => {
      grantPermissions('ordersAdminList', 'ordersAdminUpdate')

      await renderQueue()

      expect(screen.queryByTestId('admin-order-remove')).not.toBeInTheDocument()
      expect(
        order(4).getByTestId('admin-order-status-ready'),
      ).toBeInTheDocument()
    })
  })

  describe('with the permission to list only', () => {
    it('should show the orders without any action', async () => {
      grantPermissions('ordersAdminList')

      await renderQueue()

      expect(orderIds()).toEqual(['#4', '#5', '#6', '#7'])
      expect(
        screen.queryByTestId(/^admin-order-status-/),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-paid')).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-locked')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('admin-order-lock-open'),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('admin-order-remove')).not.toBeInTheDocument()
    })
  })
})
