// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { type OfferPaymentMethod } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  ORDER_NOTE_MAX_LENGTH,
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { type CartRow } from '~/utils/orderCart'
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
  },
  {
    kind: OrderLineKind.BUNDLE,
    id: 4,
    name: 'Menü',
    price: 500,
    quantity: 1,
    available: 3,
    problem: null,
  },
]
const paymentMethods: OfferPaymentMethod[] = [
  { id: 2, name: 'Bar', kind: PaymentMethodKind.MANUAL },
  { id: 5, name: 'PayPal', kind: PaymentMethodKind.MANUAL },
]

const renderDialog = async (
  props: { modelValue?: boolean; paymentMethods?: OfferPaymentMethod[] } = {},
) => {
  const view = renderComponent(DialogOrderCheckout, {
    props: { modelValue: true, rows, paymentMethods, ...props },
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

  describe('placing the order', () => {
    it('should send the payment method, the note and the lines of the cart', async () => {
      const view = await renderDialog()

      await place()

      expect(apiPlace).toHaveBeenCalledExactlyOnceWith({
        paymentMethodId: 2,
        note: '',
        lines: [
          { kind: OrderLineKind.ITEM, id: 1, quantity: 2 },
          { kind: OrderLineKind.BUNDLE, id: 4, quantity: 1 },
        ],
      })
      expect(view.emitted('placed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
      expect(view.emitted('failed')).toBeUndefined()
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
      expect(view.emitted('failed')).toHaveLength(1)
    })

    it('should not send the order a second time while the first is on its way', async () => {
      let resolveOrder: (value: { id: number }) => void = () => undefined
      apiPlace.mockReturnValue(
        // eslint-disable-next-line compat/compat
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
