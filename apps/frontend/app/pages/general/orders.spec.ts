// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import type {
  OrderEntry,
  OrderListPayload,
} from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  BalanceTransactionKind,
  OrderLineKind,
  OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import Orders from './orders.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

const { apiCatalog, apiOwnOrders, apiBalance, apiPlace, apiCancel } =
  vi.hoisted(() => ({
    apiCatalog: vi.fn(),
    apiOwnOrders: vi.fn(),
    apiBalance: vi.fn(),
    apiPlace: vi.fn(),
    apiCancel: vi.fn(),
  }))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/general/useOrders', async (importOriginal) => {
  const { default: useOrders } =
    await importOriginal<
      typeof import('~/composables/pages/general/useOrders')
    >()
  return {
    default: () => ({
      ...useOrders(),
      apiCatalog,
      apiOwnOrders,
      apiBalance,
      apiPlace,
      apiCancel,
    }),
  }
})

const catalog: OrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: '0,5 l',
      price: 250,
      listPrice: 250,
      discountId: null,
      stock: null,
      imagePath: null,
      tagIds: [],
    },
    {
      id: 2,
      name: 'Chips',
      description: 'Paprika',
      price: 300,
      listPrice: 300,
      discountId: null,
      stock: 3,
      imagePath: null,
      tagIds: [],
    },
    {
      id: 3,
      name: 'Wasser',
      description: '',
      price: 100,
      listPrice: 100,
      discountId: null,
      stock: 0,
      imagePath: null,
      tagIds: [],
    },
  ],
  bundles: [
    {
      id: 1,
      name: 'Menü',
      description: 'Cola und Chips',
      price: 500,
      listPrice: 500,
      discountId: null,
      available: 3,
      imagePath: null,
      tagIds: [],
      contents: [
        { itemId: 1, name: 'Cola', quantity: 1 },
        { itemId: 2, name: 'Chips', quantity: 1 },
      ],
    },
  ],
  paymentMethods: [
    { id: 1, name: 'Bar', kind: PaymentMethodKind.MANUAL },
    { id: 2, name: 'PayPal', kind: PaymentMethodKind.MANUAL },
  ],
  discounts: [],
  serverNow: '',
}
const withBalanceMethod: OrderCatalogPayload = {
  ...catalog,
  paymentMethods: [
    ...catalog.paymentMethods,
    { id: 3, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
  ],
}
const withoutCola: OrderCatalogPayload = {
  ...catalog,
  items: catalog.items.filter((item) => item.name !== 'Cola'),
}

const createOrder = (
  id: number,
  overrides: Partial<OrderEntry> = {},
): OrderEntry => ({
  id,
  userId: 3,
  username: 'anna',
  status: OrderStatus.ORDERED,
  isLocked: false,
  isPaid: false,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Bar',
  total: 250,
  createdAt: '2019-11-22T12:40:00.000Z',
  statusChangedAt: '2019-11-22T12:40:00.000Z',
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

// the newest first, as the route sends them
const ownOrders: OrderListPayload = [
  createOrder(9, { status: OrderStatus.READY }),
  createOrder(7),
]

const noTransactions: OwnBalancePayload = {
  balance: 0,
  hasCard: false,
  transactions: [],
  hasMore: false,
}
const ownBalance: OwnBalancePayload = {
  balance: 500,
  hasCard: true,
  transactions: [
    {
      id: 1,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 500,
      orderId: null,
      foodRunId: null,
      createdAt: '2019-11-22T12:00:00.000Z',
    },
  ],
  hasMore: false,
}

const renderPage = () =>
  renderAsyncComponent(Orders, {
    global: {
      mocks: {
        // with the parameters, so the specs see what the page puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })

const cardNames = () =>
  screen
    .queryAllByTestId('order-offer-card')
    .map((card) =>
      within(card).getByTestId('widget-header-text').textContent.trim(),
    )
const offerCard = (name: string) => {
  const card = screen
    .getAllByTestId('order-offer-card')
    .find(
      (candidate) =>
        within(candidate)
          .getByTestId('widget-header-text')
          .textContent.trim() === name,
    )
  if (!card) {
    throw new Error(`no offer card for ${name}`)
  }
  return within(card)
}
const addToCart = async (name: string) => {
  await userEvent.click(offerCard(name).getByTestId('order-offer-add'))
}
const orderNumbers = () =>
  screen
    .queryAllByTestId('order-card')
    .map((card) =>
      within(card).getByTestId('widget-header-text').textContent.trim(),
    )

const openCheckout = async () => {
  await userEvent.click(
    screen.getByRole('button', { name: 'pages.orders.cart.checkout' }),
  )
  return within(await screen.findByRole('dialog'))
}

describe('orders page', () => {
  beforeEach(() => {
    apiCatalog.mockReset().mockResolvedValue(catalog)
    apiOwnOrders.mockReset().mockResolvedValue(ownOrders)
    apiBalance.mockReset().mockResolvedValue(noTransactions)
    apiPlace.mockReset().mockResolvedValue({ id: 20 })
    apiCancel.mockReset().mockResolvedValue({})
  })

  it('should set the page title', async () => {
    await renderPage()

    expect(pageTitle()).toBe('menu.party.orders')
  })

  it('should show the header of the page', async () => {
    await renderPage()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'menu.party.orders',
    )
  })

  describe('the offer', () => {
    it('should show the bundles, then the items, in the order the route sent them', async () => {
      await renderPage()

      expect(cardNames()).toEqual(['Menü', 'Cola', 'Chips', 'Wasser'])
      expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument()
    })

    it('should show the stock of the entries', async () => {
      await renderPage()

      expect(
        offerCard('Wasser').getByTestId('order-offer-stock'),
      ).toHaveTextContent('pages.orders.soldOut')
      expect(
        offerCard('Cola').queryByTestId('order-offer-stock'),
      ).not.toBeInTheDocument()
    })

    it('should say there is nothing to order without an offer', async () => {
      apiCatalog.mockResolvedValue({
        items: [],
        bundles: [],
        paymentMethods: [],
        discounts: [],
        serverNow: '',
      })

      await renderPage()

      expect(screen.getByTestId('orders-empty')).toHaveTextContent(
        'pages.orders.empty',
      )
      expect(screen.queryAllByTestId('order-offer-card')).toEqual([])
    })

    it('should say so when the offer could not be loaded', async () => {
      apiCatalog.mockResolvedValue(null)

      await renderPage()

      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument()
    })

    it('should load the offer again on a retry', async () => {
      apiCatalog.mockResolvedValue(null)
      await renderPage()
      apiCatalog.mockResolvedValue(catalog)

      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(cardNames()).toHaveLength(4)
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })
  })

  describe('without permissions', () => {
    it('should show the offer without a way to order and without orders', async () => {
      await renderPage()

      expect(cardNames()).toHaveLength(4)
      expect(screen.queryByTestId('order-offer-add')).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
      expect(screen.queryByTestId('orders-own')).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-card')).not.toBeInTheDocument()
    })

    it('should not ask for the own orders', async () => {
      await renderPage()

      expect(apiOwnOrders).not.toHaveBeenCalled()
    })
  })

  describe('the cart', () => {
    beforeEach(() => {
      grantPermissions('ordersCreate')
    })

    it('should offer to add every entry that is not sold out', async () => {
      await renderPage()

      expect(screen.getAllByTestId('order-offer-add')).toHaveLength(4)
      expect(offerCard('Wasser').getByTestId('order-offer-add')).toBeDisabled()
      expect(offerCard('Cola').getByTestId('order-offer-add')).toBeEnabled()
    })

    it('should not show it while it is empty', async () => {
      await renderPage()

      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
    })

    it('should hold what was added, a second time as the quantity', async () => {
      await renderPage()

      await addToCart('Cola')
      await addToCart('Cola')
      await addToCart('Menü')

      const rows = screen.getAllByTestId('order-cart-row')
      expect(rows).toHaveLength(2)
      expect(
        within(rows[0]).getByTestId('order-cart-quantity'),
      ).toHaveTextContent('2')
      expect(rows[0]).toHaveTextContent('Cola')
      expect(rows[1]).toHaveTextContent('Menü')
      expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
        'currency 10',
      )
    })

    it('should not take more of an entry than there are', async () => {
      await renderPage()

      for (let times = 0; times < 5; times++) {
        await addToCart('Chips')
      }

      expect(screen.getByTestId('order-cart-quantity')).toHaveTextContent('3')
    })

    it('should change the quantity and take a line out', async () => {
      await renderPage()
      await addToCart('Cola')
      await addToCart('Cola')

      await userEvent.click(screen.getByTestId('order-cart-less'))
      expect(screen.getByTestId('order-cart-quantity')).toHaveTextContent('1')

      await userEvent.click(screen.getByTestId('order-cart-less'))
      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
    })

    it('should keep the cart after a look at another page', async () => {
      const view = await renderPage()
      await addToCart('Cola')
      view.unmount()

      await renderPage()

      expect(screen.getByTestId('order-cart-quantity')).toHaveTextContent('1')
    })

    it('should not show the cart to whoever logs in next on another page', async () => {
      useUser().user.value.userId = 3
      const view = await renderPage()
      await addToCart('Cola')
      view.unmount()
      useUser().user.value.userId = 4

      await renderPage()

      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
    })

    it('should hide the cart once the permission to order is gone', async () => {
      await renderPage()
      await addToCart('Cola')

      grantPermissions('ordersList')
      await flushPromises()

      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-offer-add')).not.toBeInTheDocument()
    })

    it('should show the bar with the cart while the cart is out of view', async () => {
      await renderPage()
      expect(screen.queryByTestId('order-cart-bar')).not.toBeInTheDocument()

      await addToCart('Cola')
      await addToCart('Menü')

      // jsdom sees no element on screen, so the cart counts as out of view
      expect(screen.getByTestId('order-cart-bar-summary')).toHaveTextContent(
        'pages.orders.cartBar.summary {"count":2}',
      )
      expect(screen.getByTestId('order-cart-bar-summary')).toHaveTextContent(
        'currency 7.5',
      )
    })

    it('should scroll to the cart from the bar', async () => {
      await renderPage()
      await addToCart('Cola')
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

      await userEvent.click(screen.getByTestId('order-cart-bar-show'))

      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
        behavior: 'smooth',
        block: 'start',
      })
      // The page scrolls the wrapper of the cart, which it also focuses.
      const wrapper = screen.getByTestId('order-cart').closest('.orders-cart')
      expect(wrapper).not.toBeNull()
      expect(scrollIntoView.mock.contexts).toEqual([wrapper])
    })

    it('should not show the bar without the permission to order', async () => {
      await renderPage()
      await addToCart('Cola')

      grantPermissions('ordersList')
      await flushPromises()

      expect(screen.queryByTestId('order-cart-bar')).not.toBeInTheDocument()
    })

    it('should mark a line when an entry in it has fewer left than the cart holds', async () => {
      await renderPage()
      for (let times = 0; times < 3; times++) {
        await addToCart('Chips')
      }
      apiCatalog.mockResolvedValue({
        ...catalog,
        items: catalog.items.map((item) =>
          item.name === 'Chips' ? { ...item, stock: 1 } : item,
        ),
      })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(screen.getByTestId('order-cart-problem')).toHaveTextContent(
        'pages.orders.cart.stock',
      )
      expect(screen.getByTestId('order-cart-checkout')).toBeDisabled()
    })
  })

  describe('checking out', () => {
    beforeEach(() => {
      grantPermissions('ordersCreate')
    })

    it('should open the dialog with the payment methods of the offer', async () => {
      await renderPage()
      await addToCart('Cola')

      const dialog = await openCheckout()

      expect(
        dialog.getByText('pages.orders.checkout.title'),
      ).toBeInTheDocument()
      expect(dialog.getByRole('radio', { name: 'Bar' })).toBeChecked()
      expect(dialog.getByRole('radio', { name: 'PayPal' })).toBeInTheDocument()
    })

    it('should send the cart', async () => {
      await renderPage()
      await addToCart('Cola')
      await addToCart('Cola')
      await addToCart('Menü')
      const dialog = await openCheckout()

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledExactlyOnceWith(
        {
          paymentMethodId: 1,
          note: '',
          lines: [
            { kind: OrderLineKind.ITEM, id: 1, quantity: 2 },
            { kind: OrderLineKind.BUNDLE, id: 1, quantity: 1 },
          ],
          expectedPrices: { 'item:1': 250, 'itemGroup:1': 500 },
        },
        expect.any(Function) as (code: unknown) => boolean,
      )
    })

    it('should empty the cart and load the shop again after an order', async () => {
      await renderPage()
      await addToCart('Cola')
      const dialog = await openCheckout()
      apiCatalog.mockResolvedValue(withoutCola)

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(cardNames()).toEqual(['Menü', 'Chips', 'Wasser'])
    })

    it('should show the new order after placing it', async () => {
      grantPermissions('ordersCreate', 'ordersList')
      await renderPage()
      await addToCart('Cola')
      const dialog = await openCheckout()
      apiOwnOrders.mockResolvedValue([createOrder(20), ...ownOrders])

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      expect(orderNumbers()).toEqual(['#20', '#9', '#7'])
    })

    // The attendee is told by the toast of the refused order, the cart shows what changed
    it('should keep the cart and load the offer again when the order is refused', async () => {
      apiPlace.mockResolvedValue(null)
      await renderPage()
      await addToCart('Cola')
      await addToCart('Chips')
      const dialog = await openCheckout()
      apiCatalog.mockResolvedValue(withoutCola)

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(apiCatalog).toHaveBeenCalledTimes(2)
      const rows = screen.getAllByTestId('order-cart-row')
      expect(rows).toHaveLength(2)
      expect(rows[0]).toHaveTextContent('Cola')
      expect(
        within(rows[0]).getByTestId('order-cart-problem'),
      ).toHaveTextContent('pages.orders.cart.unavailable')
      expect(
        within(rows[1]).queryByTestId('order-cart-problem'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('order-cart-checkout')).toBeDisabled()
      // the dialog stays open
      expect(screen.getByRole('dialog')).toBeVisible()
    })

    it('should let the cart be fixed and ordered after a refused order', async () => {
      apiPlace.mockResolvedValueOnce(null)
      await renderPage()
      await addToCart('Cola')
      await addToCart('Chips')
      const dialog = await openCheckout()
      apiCatalog.mockResolvedValue(withoutCola)
      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()
      await userEvent.click(dialog.getByRole('button', { name: 'form.cancel' }))

      // takes the line that is gone out
      await userEvent.click(
        within(screen.getAllByTestId('order-cart-row')[0]).getByTestId(
          'button-delete',
        ),
      )
      const reopened = await openCheckout()
      await userEvent.click(
        reopened.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledTimes(2)
      expect(apiPlace).toHaveBeenLastCalledWith(
        {
          paymentMethodId: 1,
          note: '',
          lines: [{ kind: OrderLineKind.ITEM, id: 2, quantity: 1 }],
          expectedPrices: { 'item:2': 300 },
        },
        expect.any(Function) as (code: unknown) => boolean,
      )
      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
    })
  })

  describe('own orders', () => {
    it('should show them in the order the route sent them', async () => {
      grantPermissions('ordersList')

      await renderPage()

      expect(screen.getByTestId('orders-own')).toHaveTextContent(
        'pages.orders.own.title',
      )
      expect(orderNumbers()).toEqual(['#9', '#7'])
    })

    it('should not show the section before there is an order', async () => {
      grantPermissions('ordersList')
      apiOwnOrders.mockResolvedValue([])

      await renderPage()

      expect(screen.queryByTestId('orders-own')).not.toBeInTheDocument()
    })

    it('should show the orders and the cart next to each other', async () => {
      grantPermissions('ordersCreate', 'ordersList')

      await renderPage()
      await addToCart('Cola')

      expect(screen.getByTestId('order-cart')).toBeInTheDocument()
      expect(orderNumbers()).toEqual(['#9', '#7'])
    })

    it('should show the open orders above the offer and the past ones below it', async () => {
      grantPermissions('ordersList')
      apiOwnOrders.mockResolvedValue([
        createOrder(12, { status: OrderStatus.DONE }),
        createOrder(11, { status: OrderStatus.READY }),
        createOrder(10, { status: OrderStatus.CANCELED }),
        createOrder(8),
        createOrder(6, { status: OrderStatus.REJECTED }),
      ])

      await renderPage()

      const open = screen.getByTestId('orders-own')
      const past = screen.getByTestId('orders-past')
      expect(past).toHaveTextContent('pages.orders.own.past')
      const firstOffer = screen.getAllByTestId('order-offer-card')[0]
      // the open orders come before the offer, the past ones after it
      expect(
        open.compareDocumentPosition(firstOffer) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(
        past.compareDocumentPosition(firstOffer) &
          Node.DOCUMENT_POSITION_PRECEDING,
      ).toBeTruthy()
      expect(orderNumbers()).toEqual(['#11', '#8', '#12', '#10', '#6'])
    })

    it('should leave out the past section without a past order', async () => {
      grantPermissions('ordersList')

      await renderPage()

      expect(screen.getByTestId('orders-own')).toBeInTheDocument()
      expect(screen.queryByTestId('orders-past')).not.toBeInTheDocument()
    })

    it('should leave out the open section without an open order', async () => {
      grantPermissions('ordersList')
      apiOwnOrders.mockResolvedValue([
        createOrder(12, { status: OrderStatus.DONE }),
      ])

      await renderPage()

      expect(screen.queryByTestId('orders-own')).not.toBeInTheDocument()
      expect(orderNumbers()).toEqual(['#12'])
    })

    it('should keep the orders when loading them fails', async () => {
      grantPermissions('ordersList')
      await renderPage()
      apiOwnOrders.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(orderNumbers()).toEqual(['#9', '#7'])
    })
  })

  describe('canceling an order', () => {
    const cancelOrder = async (number: string) => {
      const card = screen
        .getAllByTestId('order-card')
        .find((candidate) => candidate.textContent.includes(number))
      await userEvent.click(within(card!).getByTestId('order-cancel'))
      return within(await screen.findByRole('dialog'))
    }

    it('should offer it only with the permission', async () => {
      grantPermissions('ordersList')

      await renderPage()

      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
    })

    it('should offer it for an order that can be canceled', async () => {
      grantPermissions('ordersList', 'ordersUpdate')

      await renderPage()

      // #9 is ready already
      expect(screen.getAllByTestId('order-cancel')).toHaveLength(1)
    })

    it('should cancel an order only after it was confirmed', async () => {
      grantPermissions('ordersList', 'ordersUpdate')
      await renderPage()

      const dialog = await cancelOrder('#7')

      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.orders.own.confirmCancel {"id":7}',
      )
      expect(apiCancel).not.toHaveBeenCalled()
    })

    it('should cancel the order and load the shop again', async () => {
      grantPermissions('ordersList', 'ordersUpdate')
      await renderPage()
      const dialog = await cancelOrder('#7')
      apiOwnOrders.mockResolvedValue([
        ownOrders[0],
        createOrder(7, { status: OrderStatus.CANCELED }),
      ])

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.own.cancel' }),
      )
      await flushPromises()

      expect(apiCancel).toHaveBeenCalledExactlyOnceWith(7)
      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      // the stock of the order is back
      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
    })

    it('should not cancel when the confirmation is dismissed', async () => {
      grantPermissions('ordersList', 'ordersUpdate')
      await renderPage()
      const dialog = await cancelOrder('#7')

      // "Keep order", so the way out doesn't read like the cancel itself
      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.own.keep' }),
      )

      expect(apiCancel).not.toHaveBeenCalled()
    })

    it('should load the orders again when the cancel is refused', async () => {
      grantPermissions('ordersList', 'ordersUpdate')
      apiCancel.mockResolvedValue(null)
      await renderPage()
      const dialog = await cancelOrder('#7')
      apiOwnOrders.mockResolvedValue([
        ownOrders[0],
        createOrder(7, { isLocked: true }),
      ])

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.own.cancel' }),
      )
      await flushPromises()

      expect(screen.queryByTestId('order-cancel')).not.toBeInTheDocument()
      expect(screen.getByTestId('order-locked')).toBeInTheDocument()
    })
  })

  describe('the balance', () => {
    const balanceAmount = () => screen.getByTestId('order-balance-amount')

    it('should show it while a balance method is on offer', async () => {
      grantPermissions('ordersList')
      apiCatalog.mockResolvedValue(withBalanceMethod)

      await renderPage()

      expect(apiBalance).toHaveBeenCalledOnce()
      expect(screen.getByTestId('order-balance')).toBeInTheDocument()
      expect(balanceAmount()).toHaveTextContent('currency 0')
    })

    it('should not show it without a balance method and without a transaction', async () => {
      grantPermissions('ordersList')

      await renderPage()

      expect(screen.queryByTestId('order-balance')).not.toBeInTheDocument()
    })

    it('should show it with a transaction, also without a balance method', async () => {
      grantPermissions('ordersList')
      apiBalance.mockResolvedValue(ownBalance)

      await renderPage()

      expect(balanceAmount()).toHaveTextContent('currency 5')
      expect(screen.getAllByTestId('order-balance-transaction')).toHaveLength(1)
    })

    it('should neither ask for it nor show it without the permission to list the own orders', async () => {
      apiCatalog.mockResolvedValue(withBalanceMethod)
      apiBalance.mockResolvedValue(ownBalance)

      await renderPage()

      expect(apiBalance).not.toHaveBeenCalled()
      expect(screen.queryByTestId('order-balance')).not.toBeInTheDocument()
    })

    it('should load it again on a live update', async () => {
      grantPermissions('ordersList')
      apiCatalog.mockResolvedValue(withBalanceMethod)
      await renderPage()
      apiBalance.mockResolvedValue(ownBalance)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(apiBalance).toHaveBeenCalledTimes(2)
      expect(balanceAmount()).toHaveTextContent('currency 5')
    })

    it('should keep it when loading it again fails', async () => {
      grantPermissions('ordersList')
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()
      apiBalance.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(balanceAmount()).toHaveTextContent('currency 5')
    })

    // the cart holds 7,50 €, the balance is 5 €
    it('should tell the checkout the balance, which is not enough for the cart', async () => {
      grantPermissions('ordersCreate', 'ordersList')
      apiCatalog.mockResolvedValue(withBalanceMethod)
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()
      await addToCart('Menü')
      await addToCart('Cola')

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.cart.checkout' }),
      )
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.click(dialog.getByRole('radio', { name: 'Guthaben' }))

      expect(dialog.getByTestId('order-checkout-balance')).toHaveTextContent(
        'currency 5',
      )
      expect(dialog.getByTestId('order-checkout-not-enough')).toBeVisible()
      expect(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      ).toBeDisabled()
    })

    it('should load it again after an order, which may have paid from it', async () => {
      grantPermissions('ordersCreate', 'ordersList')
      apiCatalog.mockResolvedValue(withBalanceMethod)
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()
      await addToCart('Cola')
      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.cart.checkout' }),
      )
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.click(dialog.getByRole('radio', { name: 'Guthaben' }))
      apiBalance.mockResolvedValue({ ...ownBalance, balance: 250 })

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ paymentMethodId: 3 }),
        expect.any(Function) as (code: unknown) => boolean,
      )
      expect(apiBalance).toHaveBeenCalledTimes(2)
      expect(balanceAmount()).toHaveTextContent('currency 2.5')
    })

    // e.g. it was spent on another device meanwhile, the toast says it isn't enough
    it('should load it again when the order is refused, and say then that it is not enough', async () => {
      grantPermissions('ordersCreate', 'ordersList')
      apiCatalog.mockResolvedValue(withBalanceMethod)
      apiBalance.mockResolvedValue(ownBalance)
      apiPlace.mockResolvedValue(null)
      await renderPage()
      await addToCart('Cola')
      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.cart.checkout' }),
      )
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.click(dialog.getByRole('radio', { name: 'Guthaben' }))
      apiBalance.mockResolvedValue({ ...ownBalance, balance: 100 })

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiBalance).toHaveBeenCalledTimes(2)
      expect(dialog.getByTestId('order-checkout-not-enough')).toBeVisible()
      expect(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      ).toBeDisabled()
    })

    it('should load it again after a cancel, which refunds a payment', async () => {
      grantPermissions('ordersList', 'ordersUpdate')
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()
      const card = screen
        .getAllByTestId('order-card')
        .find((candidate) => candidate.textContent.includes('#7'))
      await userEvent.click(within(card!).getByTestId('order-cancel'))
      const dialog = within(await screen.findByRole('dialog'))
      apiBalance.mockResolvedValue({ ...ownBalance, balance: 750 })

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.own.cancel' }),
      )
      await flushPromises()

      expect(apiBalance).toHaveBeenCalledTimes(2)
      expect(balanceAmount()).toHaveTextContent('currency 7.5')
    })

    it('should not show the balance of one viewer to the next, also when loading theirs fails', async () => {
      grantPermissions('ordersList')
      useUser().user.value.userId = 3
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()
      expect(balanceAmount()).toHaveTextContent('currency 5')
      apiBalance.mockResolvedValue(null)

      useUser().user.value.userId = 4
      await flushPromises()

      expect(apiBalance).toHaveBeenCalledTimes(2)
      expect(screen.queryByTestId('order-balance')).not.toBeInTheDocument()
    })

    it('should hide it once the viewer logs out', async () => {
      grantPermissions('ordersList')
      useUser().user.value.userId = 3
      apiBalance.mockResolvedValue(ownBalance)
      await renderPage()

      const { user } = useUser()
      user.value.userId = null
      user.value.isLoggedIn = false
      user.value.permissions = []
      await flushPromises()

      expect(screen.queryByTestId('order-balance')).not.toBeInTheDocument()
      expect(apiBalance).toHaveBeenCalledOnce()
    })
  })

  // Login and logout happen on the page itself, without a reload or a navigation
  describe('following the logged in user', () => {
    const logIn = (userId: number, ...routeNames: string[]) => {
      grantPermissions(...routeNames)
      useUser().user.value.userId = userId
    }
    const logOut = () => {
      const { user } = useUser()
      user.value.userId = null
      user.value.isLoggedIn = false
      user.value.permissions = []
    }
    const ordersOfBen = [createOrder(30, { userId: 4, username: 'ben' })]

    it('should load and show the orders once the viewer logs in', async () => {
      await renderPage()
      expect(apiOwnOrders).not.toHaveBeenCalled()
      expect(screen.queryByTestId('orders-own')).not.toBeInTheDocument()

      logIn(3, 'ordersList')
      await flushPromises()

      expect(apiOwnOrders).toHaveBeenCalledOnce()
      expect(orderNumbers()).toEqual(['#9', '#7'])
    })

    it('should drop the orders once the viewer logs out', async () => {
      logIn(3, 'ordersList', 'ordersUpdate')
      await renderPage()
      expect(orderNumbers()).toEqual(['#9', '#7'])

      logOut()
      await flushPromises()

      expect(screen.queryByTestId('orders-own')).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-card')).not.toBeInTheDocument()
      // there is nothing to ask for without the permission
      expect(apiOwnOrders).toHaveBeenCalledOnce()
    })

    it('should show the orders of the next viewer only', async () => {
      logIn(3, 'ordersList', 'ordersUpdate')
      await renderPage()
      logOut()
      await flushPromises()
      apiOwnOrders.mockResolvedValue(ordersOfBen)

      logIn(4, 'ordersList', 'ordersUpdate')
      await flushPromises()

      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      expect(orderNumbers()).toEqual(['#30'])
    })

    it('should load the orders of another viewer who is logged in without a logout between', async () => {
      logIn(3, 'ordersList')
      await renderPage()
      apiOwnOrders.mockResolvedValue(ordersOfBen)

      useUser().user.value.userId = 4
      await flushPromises()

      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      expect(orderNumbers()).toEqual(['#30'])
    })

    it('should not keep the orders of the one viewer when those of the next fail to load', async () => {
      logIn(3, 'ordersList')
      await renderPage()
      apiOwnOrders.mockResolvedValue(null)

      useUser().user.value.userId = 4
      await flushPromises()

      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      expect(screen.queryByTestId('order-card')).not.toBeInTheDocument()
    })

    it('should not carry the cart over to the next viewer', async () => {
      logIn(3, 'ordersCreate')
      await renderPage()
      await addToCart('Cola')
      expect(screen.getByTestId('order-cart')).toBeInTheDocument()

      logOut()
      await flushPromises()
      logIn(4, 'ordersCreate')
      await flushPromises()

      expect(screen.queryByTestId('order-cart')).not.toBeInTheDocument()
      // the next viewer starts with an empty cart
      await addToCart('Chips')
      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
    })

    it('should keep the cart when only the permissions change', async () => {
      logIn(3, 'ordersCreate')
      await renderPage()
      await addToCart('Cola')

      grantPermissions('ordersCreate', 'ordersList')
      await flushPromises()

      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
      expect(orderNumbers()).toEqual(['#9', '#7'])
    })
  })

  describe('keeping up to date', () => {
    it('should load the offer and the orders again on a live update', async () => {
      grantPermissions('ordersList')
      await renderPage()
      apiCatalog.mockResolvedValue(withoutCola)
      apiOwnOrders.mockResolvedValue([ownOrders[0]])

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(apiOwnOrders).toHaveBeenCalledTimes(2)
      expect(cardNames()).toEqual(['Menü', 'Chips', 'Wasser'])
      expect(orderNumbers()).toEqual(['#9'])
    })

    it('should keep the offer when loading it fails', async () => {
      await renderPage()
      apiCatalog.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(cardNames()).toEqual(['Menü', 'Cola', 'Chips', 'Wasser'])
      expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument()
    })
  })

  describe('the closed shop', () => {
    const config = () => useSettings().settings.value.config
    const resetShop = () => {
      config().shopClosed = false
      config().shopClosedReason = ''
      config().shopReopensAt = ''
      config().shopOpeningHours = ''
      config().timeZone = 'UTC'
    }
    beforeEach(() => {
      grantPermissions('ordersCreate')
      resetShop()
    })
    afterEach(() => {
      vi.useRealTimers()
      resetShop()
    })

    it('should disable the cart while closed', async () => {
      await renderPage()
      await addToCart('Cola')
      expect(screen.getByTestId('order-cart-checkout')).toBeEnabled()
      expect(screen.queryByTestId('shop-closed-banner')).not.toBeInTheDocument()

      config().shopClosed = true
      config().shopClosedReason = 'Cash up'
      await flushPromises()

      expect(screen.getByTestId('order-cart-checkout')).toBeDisabled()
      expect(screen.getByTestId('shop-closed-banner')).toBeVisible()
      expect(screen.getByTestId('shop-closed-reason')).toHaveTextContent(
        'Cash up',
      )
      // the cart keeps its lines
      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
    })

    it('should open at the window start without a reload', async () => {
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      vi.setSystemTime(new Date('2019-11-22T09:59:58.000Z'))
      config().shopOpeningHours = '10:00-12:00'
      await renderPage()
      expect(screen.getByTestId('shop-closed-banner')).toBeVisible()
      expect(screen.getByTestId('shop-closed-next')).toBeVisible()

      await vi.advanceTimersByTimeAsync(5000)

      expect(screen.queryByTestId('shop-closed-banner')).not.toBeInTheDocument()
    })

    it('should show the banner after a refused order', async () => {
      apiPlace.mockImplementation(
        async (_body: object, onError: (code: unknown) => boolean) => {
          onError('shopClosed')
          return null
        },
      )
      await renderPage()
      await addToCart('Cola')
      const dialog = await openCheckout()
      expect(screen.queryByTestId('shop-closed-banner')).not.toBeInTheDocument()

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(screen.getByTestId('shop-closed-banner')).toBeVisible()
    })
  })

  describe('the discount', () => {
    const config = () => useSettings().settings.value.config
    const happyHour: Discount = {
      id: 5,
      name: 'Happy hour',
      kind: DiscountKind.PERCENT,
      value: 20,
      startsAt: '2019-11-22T10:00:00.000Z',
      endsAt: '2019-11-22T12:00:00.000Z',
      dailyFrom: null,
      dailyUntil: null,
      isActive: true,
      targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
    }
    // the offer as the server sends it while the happy hour runs
    const duringHappyHour: OrderCatalogPayload = {
      ...catalog,
      items: catalog.items.map((item) =>
        item.id === 1 ? { ...item, price: 200, discountId: 5 } : item,
      ),
      discounts: [happyHour],
    }
    beforeEach(() => {
      grantPermissions('ordersCreate')
      config().timeZone = 'UTC'
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      vi.setSystemTime(new Date('2019-11-22T11:59:58.000Z'))
      apiCatalog.mockResolvedValue(duringHappyHour)
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('shows the list price struck out during a discount', async () => {
      await renderPage()
      await addToCart('Cola')

      const cola = offerCard('Cola')
      expect(cola.getByTestId('order-offer-price')).toHaveTextContent(
        'currency 2',
      )
      expect(cola.getByTestId('order-offer-list-price')).toHaveTextContent(
        'currency 2.5',
      )
      expect(cola.getByTestId('order-offer-discount')).toHaveTextContent(
        'Happy hour',
      )
      const chips = offerCard('Chips')
      expect(
        chips.queryByTestId('order-offer-list-price'),
      ).not.toBeInTheDocument()
      expect(
        chips.queryByTestId('order-offer-discount'),
      ).not.toBeInTheDocument()
      const row = within(screen.getByTestId('order-cart-row'))
      expect(row.getByTestId('order-cart-price')).toHaveTextContent(
        'currency 2',
      )
      expect(row.getByTestId('order-cart-list-price')).toHaveTextContent(
        'currency 2.5',
      )
      expect(row.getByTestId('order-cart-discount')).toHaveTextContent(
        'Happy hour',
      )
    })

    it('flips back at the end of the window without a reload', async () => {
      await renderPage()
      await addToCart('Cola')

      await vi.advanceTimersByTimeAsync(5000)

      const cola = offerCard('Cola')
      expect(cola.getByTestId('order-offer-price')).toHaveTextContent(
        'currency 2.5',
      )
      expect(
        cola.queryByTestId('order-offer-list-price'),
      ).not.toBeInTheDocument()
      expect(cola.queryByTestId('order-offer-discount')).not.toBeInTheDocument()
      expect(screen.getByTestId('order-cart-price')).toHaveTextContent(
        'currency 2.5',
      )
      expect(apiCatalog).toHaveBeenCalledOnce()
    })

    it('reloads the items on 409 and keeps the cart', async () => {
      apiPlace.mockImplementation(
        async (_body: object, onError: (code: unknown) => boolean) => {
          onError('orderPriceChanged')
          return null
        },
      )
      await renderPage()
      await addToCart('Cola')
      const dialog = await openCheckout()
      // the happy hour ended on the server meanwhile
      apiCatalog.mockResolvedValue(catalog)

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.orders.checkout.place' }),
      )
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledWith(
        expect.objectContaining({ expectedPrices: { 'item:1': 200 } }),
        expect.any(Function) as (code: unknown) => boolean,
      )
      expect(apiCatalog).toHaveBeenCalledTimes(2)
      // the second load follows the refused order, it is no load of its own
      expect(apiPlace.mock.invocationCallOrder[0]).toBeLessThan(
        apiCatalog.mock.invocationCallOrder[1],
      )
      const row = within(screen.getByTestId('order-cart-row'))
      expect(row.getByTestId('order-cart-name')).toHaveTextContent('Cola')
      expect(row.getByTestId('order-cart-price')).toHaveTextContent(
        'currency 2.5',
      )
      // the dialog stays open, so the attendee sends again at the new price
      expect(screen.getByRole('dialog')).toBeVisible()
    })
  })

  describe('the filter', () => {
    // the bundle is vegan, the chips carry milk and the rest has no tag
    const tagged: OrderCatalogPayload = {
      ...catalog,
      items: catalog.items.map((item) =>
        item.name === 'Chips' ? { ...item, tagIds: [11] } : item,
      ),
      bundles: catalog.bundles.map((bundle) => ({ ...bundle, tagIds: [2] })),
    }
    const chooseDiet = async (key: string) => {
      // the cards show the tags as well
      await userEvent.click(
        within(screen.getByTestId('order-tag-filter-diets')).getByText(
          `pages.orders.tags.${key}`,
        ),
      )
    }
    const chooseWithout = async (key: string) => {
      await userEvent.click(
        screen.getByRole('combobox', { name: 'pages.orders.filter.without' }),
      )
      await userEvent.click(
        await within(screen.getByRole('listbox')).findByText(
          `pages.orders.tags.${key}`,
        ),
      )
    }

    beforeEach(() => {
      apiCatalog.mockResolvedValue(tagged)
    })

    it('should hide an untagged entry and keep a vegan bundle when vegan is chosen', async () => {
      await renderPage()

      await chooseDiet('vegan')

      expect(cardNames()).toEqual(['Menü'])
    })

    it('should keep a vegan bundle when vegetarian is chosen', async () => {
      await renderPage()

      await chooseDiet('vegetarian')

      expect(cardNames()).toEqual(['Menü'])
    })

    it('should hide an entry with a tag that is left out', async () => {
      await renderPage()

      await chooseWithout('milk')

      expect(cardNames()).toEqual(['Menü', 'Cola', 'Wasser'])
    })

    it('should say so and offer to clear a filter that hides everything', async () => {
      apiCatalog.mockResolvedValue({
        ...tagged,
        items: tagged.items.map((item) => ({ ...item, tagIds: [11] })),
        bundles: tagged.bundles.map((bundle) => ({ ...bundle, tagIds: [11] })),
      })
      await renderPage()

      await chooseWithout('milk')

      expect(screen.queryAllByTestId('order-offer-card')).toEqual([])
      expect(screen.getByTestId('orders-filter-hides-all')).toHaveTextContent(
        'pages.orders.filter.hidesAll',
      )
      // the offer is not empty, only filtered out
      expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.filter.clear' }),
      )

      expect(cardNames()).toEqual(['Menü', 'Cola', 'Chips', 'Wasser'])
    })

    it('should keep what the filter hides in the cart and its total', async () => {
      grantPermissions('ordersCreate')
      await renderPage()
      await addToCart('Cola')

      await chooseDiet('vegan')

      expect(cardNames()).toEqual(['Menü'])
      const rows = screen.getAllByTestId('order-cart-row')
      expect(rows).toHaveLength(1)
      expect(rows[0]).toHaveTextContent('Cola')
      expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
        'currency 2.5',
      )
    })

    it('should still show the filter and change nothing without a tag on any entry', async () => {
      apiCatalog.mockResolvedValue(catalog)

      await renderPage()

      expect(screen.getByTestId('order-tag-filter')).toBeVisible()
      expect(cardNames()).toEqual(['Menü', 'Cola', 'Chips', 'Wasser'])
    })

    it('should not show the filter without an offer', async () => {
      apiCatalog.mockResolvedValue({
        items: [],
        bundles: [],
        paymentMethods: [],
        discounts: [],
        serverNow: '',
      })

      await renderPage()

      expect(screen.queryByTestId('order-tag-filter')).not.toBeInTheDocument()
    })
  })
})
