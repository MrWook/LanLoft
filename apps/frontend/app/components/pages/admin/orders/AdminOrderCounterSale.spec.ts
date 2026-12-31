// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import AdminOrderCounterSale from './AdminOrderCounterSale.vue'

const { apiSell, apiUndoSale, apiCatalog } = vi.hoisted(() => ({
  apiSell: vi.fn(),
  apiUndoSale: vi.fn(),
  apiCatalog: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrderCounter', async (importOriginal) => {
  const { default: useOrderCounter } =
    await importOriginal<
      typeof import('~/composables/pages/admin/useOrderCounter')
    >()
  return {
    default: () => ({ ...useOrderCounter(), apiSell, apiUndoSale }),
  }
})
vi.mock('~/composables/pages/general/useOrders', async (importOriginal) => {
  const { default: useOrders } =
    await importOriginal<
      typeof import('~/composables/pages/general/useOrders')
    >()
  return { default: () => ({ ...useOrders(), apiCatalog }) }
})

const offer: OrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: '',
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
      description: '',
      price: 300,
      listPrice: 300,
      discountId: null,
      stock: 1,
      imagePath: null,
      tagIds: [],
    },
  ],
  bundles: [],
  paymentMethods: [
    { id: 1, name: 'Bar', kind: PaymentMethodKind.MANUAL },
    { id: 3, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
  ],
  discounts: [],
  serverNow: '',
}

const counter = 'pages.ordersAdmin.counter'

// The offer with a discount on the Cola that runs all the time. The Cola's price in the catalog stays its list price,
// so the price the counter shows and measures can only come from working the discount out itself.
const discountedOffer = (
  kind: DiscountKind,
  value: number,
): OrderCatalogPayload => ({
  ...offer,
  discounts: [
    {
      id: 4,
      name: 'Happy hour',
      kind,
      value,
      startsAt: '2000-01-01T00:00:00.000Z',
      endsAt: '2100-01-01T00:00:00.000Z',
      dailyFrom: null,
      dailyUntil: null,
      isActive: true,
      targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
    },
  ],
})

const renderSale = async (props: {
  cardUid: string | null
  balance: number | null
}) => {
  const listeners = {
    onActed: vi.fn(),
    onSelling: vi.fn(),
    onSold: vi.fn(),
    onUndone: vi.fn(),
  }
  await renderAsyncComponent(AdminOrderCounterSale, {
    props: { ...props, ...listeners },
    global: {
      // The label names the method and the total, so the parameters show next to the key
      mocks: { $t: translateWithParams },
    },
  })
  return listeners
}

const addToSale = async (name: string) => {
  const card = screen
    .getAllByTestId('order-offer-card')
    .find((candidate) => candidate.textContent.includes(name))
  await userEvent.click(within(card!).getByTestId('order-offer-add'))
}
const sellButton = (id: number) => screen.getByTestId(`counter-sell-${id}`)
const hint = () => screen.queryByTestId('counter-sale-balance-hint')

describe('AdminOrderCounterSale', () => {
  beforeEach(() => {
    grantPermissions('ordersAdminSell')
    apiSell.mockReset().mockResolvedValue({ id: 30, balance: 0 })
    apiUndoSale.mockReset().mockResolvedValue({})
    apiCatalog.mockReset().mockResolvedValue(offer)
  })

  describe('the sale buttons', () => {
    it('should name the method and the total of the cart', async () => {
      await renderSale({ cardUid: null, balance: null })
      await addToSale('Cola')
      await addToSale('Cola')

      expect(sellButton(1)).toHaveTextContent(
        `${counter}.sellWith {"method":"Bar","total":"currency 5"}`,
      )
      expect(sellButton(3)).toHaveTextContent(
        `${counter}.sellWith {"method":"Guthaben","total":"currency 5"}`,
      )
    })

    it('should be disabled for an empty cart, even with a balance that covers anything', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: 5000 })

      expect(sellButton(1)).toBeDisabled()
      expect(sellButton(3)).toBeDisabled()
    })

    it('should let a manual method sell without a card', async () => {
      await renderSale({ cardUid: null, balance: null })
      await addToSale('Cola')

      expect(sellButton(1)).toBeEnabled()
      expect(sellButton(3)).toBeDisabled()
    })

    it.each([
      { balance: 250, isEnabled: true, case: 'exactly the total' },
      { balance: 251, isEnabled: true, case: 'one cent more' },
      { balance: 249, isEnabled: false, case: 'one cent less' },
      { balance: 0, isEnabled: false, case: 'nothing' },
      { balance: -100, isEnabled: false, case: 'a debt' },
    ])(
      'should let the balance pay a cart of 2.50 with $case: $isEnabled',
      async ({ balance, isEnabled }) => {
        await renderSale({ cardUid: 'A1B2C3D4', balance })
        await addToSale('Cola')

        expect(sellButton(3)).toHaveProperty('disabled', !isEnabled)
        // a short balance never keeps the cash from paying
        expect(sellButton(1)).toBeEnabled()
      },
    )

    it('should disable the balance once the cart grows past it', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: 500 })
      await addToSale('Cola')
      await addToSale('Cola')

      expect(sellButton(3)).toBeEnabled()

      await addToSale('Cola')

      expect(sellButton(3)).toBeDisabled()
    })

    // 33 % off 2.50 is 1.675, which the shop rounds to 1.68
    it.each([
      { kind: DiscountKind.PERCENT, value: 33, balance: 168, isEnabled: true },
      { kind: DiscountKind.PERCENT, value: 33, balance: 167, isEnabled: false },
      {
        kind: DiscountKind.FIXED_PRICE,
        value: 199,
        balance: 199,
        isEnabled: true,
      },
      {
        kind: DiscountKind.FIXED_PRICE,
        value: 199,
        balance: 198,
        isEnabled: false,
      },
    ])(
      'should measure a balance of $balance against the price of a $kind discount of $value: $isEnabled',
      async ({ kind, value, balance, isEnabled }) => {
        apiCatalog.mockResolvedValue(discountedOffer(kind, value))
        await renderSale({ cardUid: 'A1B2C3D4', balance })
        await addToSale('Cola')

        expect(sellButton(3)).toHaveProperty('disabled', !isEnabled)
      },
    )

    it.each([
      { kind: DiscountKind.PERCENT, value: 33, total: 1.68 },
      { kind: DiscountKind.FIXED_PRICE, value: 199, total: 1.99 },
    ])(
      'should name the price of a $kind discount of $value in the total',
      async ({ kind, value, total }) => {
        apiCatalog.mockResolvedValue(discountedOffer(kind, value))
        await renderSale({ cardUid: 'A1B2C3D4', balance: null })
        await addToSale('Cola')

        expect(sellButton(3)).toHaveTextContent(`"total":"currency ${total}"`)
      },
    )

    // the account of the card is still loading, and the server refuses a charge it doesn't cover
    it('should let the balance pay while the balance of the card is not known', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: null })
      await addToSale('Cola')

      expect(sellButton(3)).toBeEnabled()
    })

    it('should disable every method for a cart with a line the shop no longer has', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: 5000 })
      await addToSale('Chips')
      apiCatalog.mockResolvedValue({
        ...offer,
        items: [offer.items[0], { ...offer.items[1], stock: 0 }],
      })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(screen.getByTestId('order-cart-problem')).toBeInTheDocument()
      expect(sellButton(1)).toBeDisabled()
      expect(sellButton(3)).toBeDisabled()
    })

    it('should disable every method while a sale is on its way', async () => {
      let answer: (value: { id: number; balance: number }) => void = () =>
        undefined
      apiSell.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      await renderSale({ cardUid: 'A1B2C3D4', balance: 5000 })
      await addToSale('Cola')

      await userEvent.click(sellButton(3))

      expect(sellButton(1)).toBeDisabled()
      expect(sellButton(3)).toBeDisabled()
      answer({ id: 30, balance: 4750 })
      await flushPromises()
    })
  })

  describe('the balance hint', () => {
    it('should ask for a card', async () => {
      await renderSale({ cardUid: null, balance: null })

      expect(hint()).toHaveTextContent(`${counter}.balanceNeedsCard`)
    })

    it('should show nothing while the balance of the card is not known', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: null })

      expect(hint()).not.toBeInTheDocument()
    })

    it('should show the balance that covers the cart exactly', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: 250 })
      await addToSale('Cola')

      expect(hint()).toHaveTextContent(`${counter}.balanceAvailable`)
      expect(useI18n().t).toHaveBeenLastCalledWith(
        `${counter}.balanceAvailable`,
        { balance: 'currency 2.5' },
      )
    })

    it('should say by how much a balance one cent short falls short', async () => {
      await renderSale({ cardUid: 'A1B2C3D4', balance: 249 })
      await addToSale('Cola')

      expect(hint()).toHaveTextContent(`${counter}.balanceShort`)
      expect(useI18n().t).toHaveBeenLastCalledWith(`${counter}.balanceShort`, {
        balance: 'currency 2.49',
        total: 'currency 2.5',
      })
    })

    it('should show nothing without a balance method', async () => {
      apiCatalog.mockResolvedValue({
        ...offer,
        paymentMethods: [offer.paymentMethods[0]],
      })
      await renderSale({ cardUid: 'A1B2C3D4', balance: 0 })

      expect(hint()).not.toBeInTheDocument()
    })
  })

  describe('selling', () => {
    it('should charge the balance of the card with the cart and the prices it shows', async () => {
      const { onActed, onSelling, onSold } = await renderSale({
        cardUid: 'A1B2C3D4',
        balance: 550,
      })
      await addToSale('Cola')
      await addToSale('Chips')
      onActed.mockClear()

      await userEvent.click(sellButton(3))
      await flushPromises()

      expect(apiSell).toHaveBeenCalledExactlyOnceWith({
        paymentMethodId: 3,
        lines: [
          { kind: OrderLineKind.ITEM, id: 1, quantity: 1 },
          { kind: OrderLineKind.ITEM, id: 2, quantity: 1 },
        ],
        expectedPrices: { 'item:1': 250, 'item:2': 300 },
        cardUid: 'A1B2C3D4',
      })
      expect(onSelling).toHaveBeenCalledOnce()
      expect(onSold).toHaveBeenCalledOnce()
      expect(onActed).toHaveBeenCalledOnce()
      expect(screen.getByTestId('counter-sale-empty')).toBeInTheDocument()
      expect(screen.getByTestId('counter-sale-sold')).toHaveTextContent(
        `${counter}.sold {"id":30,"total":"currency 5.5"}`,
      )
      // the offer is loaded again for the stock the sale took
      expect(apiCatalog).toHaveBeenCalledTimes(2)
    })

    it('should sell for cash to nobody without a card', async () => {
      await renderSale({ cardUid: null, balance: null })
      await addToSale('Cola')

      await userEvent.click(sellButton(1))
      await flushPromises()

      expect(apiSell).toHaveBeenCalledExactlyOnceWith({
        paymentMethodId: 1,
        lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 1 }],
        expectedPrices: { 'item:1': 250 },
      })
    })

    it('should keep the cart and report no sale when the sale is refused', async () => {
      apiSell.mockResolvedValue(null)
      const { onSold, onActed } = await renderSale({
        cardUid: null,
        balance: null,
      })
      await addToSale('Cola')
      onActed.mockClear()

      await userEvent.click(sellButton(1))
      await flushPromises()

      expect(onSold).not.toHaveBeenCalled()
      expect(onActed).toHaveBeenCalledOnce()
      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
      expect(sellButton(1)).toBeEnabled()
    })

    it('should report every change of the cart', async () => {
      const { onActed } = await renderSale({ cardUid: null, balance: null })

      await addToSale('Cola')
      await userEvent.click(screen.getByTestId('order-cart-more'))

      expect(onActed).toHaveBeenCalledTimes(2)
    })

    it('should bring the cart of an undone sale back and report it', async () => {
      grantPermissions('ordersAdminSell', 'ordersAdminRemove')
      const { onUndone } = await renderSale({ cardUid: null, balance: null })
      await addToSale('Cola')
      await userEvent.click(sellButton(1))
      await flushPromises()

      await userEvent.click(await screen.findByTestId('counter-sale-undo'))
      await flushPromises()

      expect(apiUndoSale).toHaveBeenCalledExactlyOnceWith(
        30,
        expect.any(Function),
      )
      expect(onUndone).toHaveBeenCalledOnce()
      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(1)
    })
  })
})
