// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { OfferPaymentMethod } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  ORDER_NOTE_MAX_LENGTH,
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { CartRow } from '~/utils/orderCart'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogOrderCheckout from './DialogOrderCheckout.vue'

const { apiPlace } = vi.hoisted(() => ({
  apiPlace: vi.fn(),
}))
vi.mock('~/composables/pages/general/useOrders', () => ({
  default: () => ({ apiPlace }),
}))

const rows: CartRow[] = [
  {
    kind: OrderLineKind.ITEM,
    id: 1,
    name: 'Cola',
    price: 250,
    quantity: 2,
    available: null,
    problem: null,
    discount: null,
  },
  {
    kind: OrderLineKind.BUNDLE,
    id: 4,
    name: 'Menü',
    price: 500,
    quantity: 1,
    available: 3,
    problem: null,
    discount: null,
  },
]
const paymentMethods: OfferPaymentMethod[] = [
  { id: 2, name: 'Bar', kind: PaymentMethodKind.MANUAL },
  { id: 5, name: 'PayPal', kind: PaymentMethodKind.MANUAL },
]

const renderDialog = async (
  props: {
    modelValue?: boolean
    paymentMethods?: OfferPaymentMethod[]
    balance?: number | null
    rows?: CartRow[]
  } = {},
) => {
  const view = renderComponent(DialogOrderCheckout, {
    props: { modelValue: true, rows, paymentMethods, balance: null, ...props },
    global: {
      mocks: {
        // the parameters show, so the missing amount can be checked
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
  await flushPromises()
  return view
}

const dialog = 'pages.orders.checkout'
const getNote = () => screen.getByLabelText(`${dialog}.note`)
const getPlaceButton = () =>
  screen.getByRole('button', { name: `${dialog}.place` })
const place = async () => {
  await userEvent.click(getPlaceButton())
}

describe('DialogOrderCheckout', () => {
  beforeEach(() => {
    apiPlace.mockReset().mockResolvedValue({ id: 8 })
  })

  it('should have a title and a hint for the note', async () => {
    await renderDialog()

    expect(screen.getByText(`${dialog}.title`)).toBeInTheDocument()
    expect(screen.getByText(`${dialog}.noteHint`)).toBeInTheDocument()
  })

  it('should list the lines of the cart with their prices', async () => {
    await renderDialog()

    expect(
      screen
        .getAllByTestId('order-checkout-line-name')
        .map((name) => name.textContent.trim()),
    ).toEqual(['2× Cola', '1× Menü'])
    expect(
      screen
        .getAllByTestId('order-checkout-line-price')
        .map((price) => price.textContent.trim()),
    ).toEqual(['currency 5', 'currency 5'])
    expect(
      screen.queryByTestId('order-checkout-line-problem'),
    ).not.toBeInTheDocument()
  })

  describe('a line that changed meanwhile', () => {
    const soldOut: CartRow[] = [
      rows[0],
      { ...rows[1], available: 0, problem: 'stock' },
    ]

    it('should mark the line and not let the order be sent', async () => {
      const view = await renderDialog({ rows: soldOut })

      expect(
        screen.getByTestId('order-checkout-line-problem'),
      ).toHaveTextContent('pages.orders.cart.stock')
      expect(screen.getByTestId('order-checkout-problem')).toHaveTextContent(
        `${dialog}.problem`,
      )
      expect(getPlaceButton()).toBeDisabled()
      // disabled, not busy: nothing is on its way
      expect(getPlaceButton()).not.toHaveClass('v-btn--loading')

      await place()

      expect(apiPlace).not.toHaveBeenCalled()
      expect(view.emitted('placed')).toBeUndefined()
    })

    // the offer follows the live updates while the dialog is open
    it('should stop the order when a line sells out while the dialog is open', async () => {
      const view = await renderDialog()
      expect(getPlaceButton()).toBeEnabled()

      await view.rerender({ rows: soldOut })

      expect(screen.getByTestId('order-checkout-problem')).toBeVisible()
      expect(getPlaceButton()).toBeDisabled()
    })
  })

  it('should show the total', async () => {
    await renderDialog()

    expect(screen.getByTestId('order-checkout-total')).toHaveTextContent(
      'currency 10',
    )
  })

  describe('payment method', () => {
    it('should offer the payment methods and preselect the first', async () => {
      await renderDialog()

      expect(screen.getAllByRole('radio')).toHaveLength(2)
      expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
      expect(screen.getByRole('radio', { name: 'PayPal' })).not.toBeChecked()
    })

    it('should send the chosen one', async () => {
      await renderDialog()

      await userEvent.click(screen.getByRole('radio', { name: 'PayPal' }))
      await place()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(apiPlace.mock.calls[0][0]).toMatchObject({ paymentMethodId: 5 })
    })

    it('should choose the first one again when the chosen one is gone', async () => {
      const view = await renderDialog()
      await userEvent.click(screen.getByRole('radio', { name: 'PayPal' }))

      await view.rerender({
        paymentMethods: [
          { id: 2, name: 'Bar' },
          { id: 7, name: 'Karte' },
        ],
      })
      await place()

      expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
      expect(apiPlace.mock.calls[0][0]).toMatchObject({ paymentMethodId: 2 })
    })

    it('should keep the chosen one when the others change', async () => {
      const view = await renderDialog()
      await userEvent.click(screen.getByRole('radio', { name: 'PayPal' }))

      await view.rerender({
        paymentMethods: [...paymentMethods, { id: 7, name: 'Karte' }],
      })

      expect(screen.getByRole('radio', { name: 'PayPal' })).toBeChecked()
    })

    it('should say there is none and not let the order be sent', async () => {
      const view = await renderDialog({ paymentMethods: [] })

      expect(screen.getByTestId('order-checkout-none')).toHaveTextContent(
        `${dialog}.noPaymentMethod`,
      )
      expect(screen.queryByRole('radio')).not.toBeInTheDocument()
      expect(getPlaceButton()).toBeDisabled()

      await place()

      expect(apiPlace).not.toHaveBeenCalled()
      expect(view.emitted('placed')).toBeUndefined()
    })

    it('should let the order be sent once a payment method is available', async () => {
      const view = await renderDialog({ paymentMethods: [] })

      await view.rerender({ paymentMethods })

      expect(getPlaceButton()).toBeEnabled()
      expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
    })
  })

  // the cart holds 10 €
  describe('paying from the balance', () => {
    const withBalance: OfferPaymentMethod[] = [
      { id: 2, name: 'Bar', kind: PaymentMethodKind.MANUAL },
      { id: 9, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
    ]
    const payFromBalance = async () => {
      await userEvent.click(screen.getByRole('radio', { name: 'Guthaben' }))
    }

    it('should show the balance next to a balance method', async () => {
      await renderDialog({ paymentMethods: withBalance, balance: 1250 })

      await payFromBalance()

      expect(screen.getByTestId('order-checkout-balance')).toHaveTextContent(
        'pages.orders.balance.title: currency 12.5',
      )
      expect(
        screen.queryByTestId('order-checkout-not-enough'),
      ).not.toBeInTheDocument()
      expect(getPlaceButton()).toBeEnabled()
    })

    it('should not show the balance next to a manual method', async () => {
      await renderDialog({ paymentMethods: withBalance, balance: 500 })

      expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
      expect(
        screen.queryByTestId('order-checkout-balance'),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('order-checkout-not-enough'),
      ).not.toBeInTheDocument()
      expect(getPlaceButton()).toBeEnabled()
    })

    it('should say the balance is not enough for the total and not let the order be sent', async () => {
      const view = await renderDialog({
        paymentMethods: withBalance,
        balance: 500,
      })
      await payFromBalance()

      // 10 € in the cart against 5 € on the balance
      expect(screen.getByTestId('order-checkout-not-enough')).toHaveTextContent(
        'pages.orders.balance.notEnough {"missing":"currency 5"}',
      )
      expect(getPlaceButton()).toBeDisabled()

      await place()

      expect(apiPlace).not.toHaveBeenCalled()
      expect(view.emitted('placed')).toBeUndefined()
    })

    describe('when the dialog opens', () => {
      const balanceFirst: OfferPaymentMethod[] = [
        { id: 9, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
        { id: 2, name: 'Bar', kind: PaymentMethodKind.MANUAL },
      ]

      it('should pick a manual method when the balance is short', async () => {
        await renderDialog({ paymentMethods: balanceFirst, balance: 500 })

        expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
        expect(getPlaceButton()).toBeEnabled()
      })

      it('should keep the balance method when the balance covers the order', async () => {
        await renderDialog({ paymentMethods: balanceFirst, balance: 1500 })

        expect(screen.getByRole('radio', { name: 'Guthaben' })).toBeChecked()
      })

      it('should pick a manual method each time it opens with too little', async () => {
        const view = await renderDialog({
          paymentMethods: balanceFirst,
          balance: 1500,
          modelValue: false,
        })

        await view.rerender({ balance: 500, modelValue: true })

        expect(screen.getByRole('radio', { name: 'Bar' })).toBeChecked()
      })

      it('should keep the balance method when there is no manual one', async () => {
        await renderDialog({ paymentMethods: [balanceFirst[0]], balance: 500 })

        expect(screen.getByRole('radio', { name: 'Guthaben' })).toBeChecked()
        expect(screen.getByTestId('order-checkout-not-enough')).toBeVisible()
      })
    })

    it('should let a balance of exactly the total pay', async () => {
      await renderDialog({ paymentMethods: withBalance, balance: 1000 })
      await payFromBalance()

      await place()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(apiPlace.mock.calls[0][0]).toMatchObject({ paymentMethodId: 9 })
    })

    it('should let a manual method send the order when the balance is not enough', async () => {
      await renderDialog({ paymentMethods: withBalance, balance: 500 })
      await payFromBalance()

      await userEvent.click(screen.getByRole('radio', { name: 'Bar' }))
      await place()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(apiPlace.mock.calls[0][0]).toMatchObject({ paymentMethodId: 2 })
    })

    it('should let the order be sent once the balance is enough', async () => {
      const view = await renderDialog({
        paymentMethods: withBalance,
        balance: 500,
      })
      await payFromBalance()

      await view.rerender({ balance: 1500 })

      expect(
        screen.queryByTestId('order-checkout-not-enough'),
      ).not.toBeInTheDocument()
      expect(getPlaceButton()).toBeEnabled()
    })

    // the backend decides when the balance could not be loaded
    it('should neither show nor check a balance that is unknown', async () => {
      await renderDialog({ paymentMethods: withBalance, balance: null })
      await payFromBalance()

      expect(
        screen.queryByTestId('order-checkout-balance'),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('order-checkout-not-enough'),
      ).not.toBeInTheDocument()
      expect(getPlaceButton()).toBeEnabled()
    })
  })

  describe('placing the order', () => {
    it('should send the payment method, the note and the lines of the cart', async () => {
      const view = await renderDialog()

      await place()

      expect(apiPlace).toHaveBeenCalledExactlyOnceWith(
        {
          paymentMethodId: 2,
          note: '',
          lines: [
            { kind: OrderLineKind.ITEM, id: 1, quantity: 2 },
            { kind: OrderLineKind.BUNDLE, id: 4, quantity: 1 },
          ],
          expectedPrices: { 'item:1': 250, 'itemGroup:4': 500 },
        },
        expect.any(Function) as (code: unknown) => boolean,
      )
      expect(view.emitted('placed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
      expect(view.emitted('failed')).toBeUndefined()
    })

    it('should tell the page the code of the refusal', async () => {
      apiPlace.mockImplementation(
        async (_body: object, onError: (code: unknown) => boolean) => {
          onError('shopClosed')
          return null
        },
      )
      const view = await renderDialog()

      await place()

      expect(view.emitted('failed')).toEqual([['shopClosed']])
    })

    it('should send no price or name along', async () => {
      await renderDialog()

      await place()

      const body = apiPlace.mock.calls[0][0] as {
        lines: Record<string, unknown>[]
      }
      expect(body.lines.map((line) => Object.keys(line).sort())).toEqual([
        ['id', 'kind', 'quantity'],
        ['id', 'kind', 'quantity'],
      ])
    })

    it('should send the note trimmed', async () => {
      await renderDialog()

      await userEvent.type(getNote(), '  ohne Zwiebeln ')
      await place()

      expect(apiPlace.mock.calls[0][0]).toMatchObject({
        note: 'ohne Zwiebeln',
      })
    })

    it('should limit the note to what the backend stores', async () => {
      await renderDialog()

      expect(getNote()).toHaveAttribute(
        'maxlength',
        String(ORDER_NOTE_MAX_LENGTH),
      )
    })

    it('should start the next order with an empty note', async () => {
      await renderDialog()
      await userEvent.type(getNote(), 'ohne Zwiebeln')

      await place()

      expect(getNote()).toHaveValue('')
    })

    it('should stay open and keep the input when the order is refused', async () => {
      apiPlace.mockResolvedValue(null)
      const view = await renderDialog()
      await userEvent.type(getNote(), 'ohne Zwiebeln')

      await place()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(view.emitted('placed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getNote()).toHaveValue('ohne Zwiebeln')
      // the page looks at the shop again, as it may have changed
      expect(view.emitted('failed')).toEqual([[null]])
    })

    it('should not send the order a second time while the first is on its way', async () => {
      let resolveOrder: (value: { id: number }) => void = () => undefined
      apiPlace.mockReturnValue(
        new Promise((resolve) => {
          resolveOrder = resolve
        }),
      )
      const view = await renderDialog()

      await userEvent.click(getPlaceButton())
      await userEvent.click(getPlaceButton())
      resolveOrder({ id: 8 })
      await flushPromises()

      expect(apiPlace).toHaveBeenCalledOnce()
      expect(view.emitted('placed')).toHaveLength(1)
    })

    it('should send the order again after a refused one', async () => {
      apiPlace.mockResolvedValueOnce(null)
      const view = await renderDialog()

      await place()
      await place()

      expect(apiPlace).toHaveBeenCalledTimes(2)
      expect(view.emitted('placed')).toHaveLength(1)
    })
  })
})
