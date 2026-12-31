// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { CartRow } from '~/utils/orderCart'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderCart from './OrderCart.vue'

const cola: CartRow = {
  kind: OrderLineKind.ITEM,
  id: 1,
  name: 'Cola',
  price: 250,
  quantity: 2,
  available: null,
  problem: null,
  discount: null,
}
const menu: CartRow = {
  kind: OrderLineKind.BUNDLE,
  id: 1,
  name: 'Menü',
  price: 500,
  quantity: 1,
  available: 3,
  problem: null,
  discount: null,
}

const renderCart = (
  rows: CartRow[] = [cola, menu],
  props: { enableCheckout?: boolean; disabled?: boolean } = {},
) => {
  return renderComponent(OrderCart, {
    props: { rows, ...props },
    global: {
      mocks: {
        // with the parameters, so the specs see what the cart puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

const getRow = (name: string) => {
  const row = screen
    .getAllByTestId('order-cart-row')
    .find((candidate) => within(candidate).queryByText(name))
  if (!row) {
    throw new Error(`no row for ${name}`)
  }
  return within(row)
}

describe('OrderCart', () => {
  it('should have a title', () => {
    renderCart()

    expect(screen.getByTestId('order-cart')).toHaveTextContent(
      'pages.orders.cart.title',
    )
  })

  it('should show a row per line with its quantity and its price', () => {
    renderCart()

    expect(screen.getAllByTestId('order-cart-row')).toHaveLength(2)
    expect(getRow('Cola').getByTestId('order-cart-quantity')).toHaveTextContent(
      '2',
    )
    expect(getRow('Cola').getByTestId('order-cart-price')).toHaveTextContent(
      'currency 5',
    )
    expect(getRow('Menü').getByTestId('order-cart-price')).toHaveTextContent(
      'currency 5',
    )
  })

  it('should show the total', () => {
    renderCart([cola, { ...menu, quantity: 2 }])

    expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
      'currency 15',
    )
  })

  describe('changing a quantity', () => {
    it('should ask for one less', async () => {
      const view = renderCart()

      await userEvent.click(getRow('Cola').getByTestId('order-cart-less'))

      expect(view.emitted('quantity')).toEqual([[OrderLineKind.ITEM, 1, 1]])
    })

    it('should ask for one more', async () => {
      const view = renderCart()

      await userEvent.click(getRow('Menü').getByTestId('order-cart-more'))

      expect(view.emitted('quantity')).toEqual([[OrderLineKind.BUNDLE, 1, 2]])
    })

    it('should ask for none when the last one is taken out', async () => {
      const view = renderCart([{ ...cola, quantity: 1 }])

      await userEvent.click(screen.getByTestId('order-cart-less'))

      expect(view.emitted('quantity')).toEqual([[OrderLineKind.ITEM, 1, 0]])
    })

    it('should remove a line', async () => {
      const view = renderCart()

      await userEvent.click(getRow('Menü').getByTestId('button-delete'))

      expect(view.emitted('quantity')).toEqual([[OrderLineKind.BUNDLE, 1, 0]])
    })

    it('should not offer more than there are', () => {
      renderCart([{ ...menu, quantity: 3, available: 3 }])

      expect(screen.getByTestId('order-cart-more')).toBeDisabled()
      expect(screen.getByTestId('order-cart-less')).toBeEnabled()
    })

    it('should not offer more than a line holds', () => {
      renderCart([{ ...cola, quantity: 20 }])

      expect(screen.getByTestId('order-cart-more')).toBeDisabled()
    })

    it('should name the line in the labels of the buttons', () => {
      renderCart([cola])

      expect(screen.getByTestId('order-cart-less')).toHaveAccessibleName(
        'pages.orders.cart.less {"name":"Cola"}',
      )
      expect(screen.getByTestId('order-cart-more')).toHaveAccessibleName(
        'pages.orders.cart.more {"name":"Cola"}',
      )
    })
  })

  describe('checkout', () => {
    it('should ask to order', async () => {
      const view = renderCart()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.cart.checkout' }),
      )

      expect(view.emitted('checkout')).toHaveLength(1)
    })

    it('should mark a line with more than there are and not let the cart be ordered', async () => {
      const view = renderCart([
        cola,
        { ...menu, quantity: 4, available: 3, problem: 'stock' },
      ])

      expect(
        getRow('Menü').getByTestId('order-cart-problem'),
      ).toHaveTextContent('pages.orders.cart.stock')
      expect(
        getRow('Cola').queryByTestId('order-cart-problem'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('order-cart-checkout')).toBeDisabled()

      await userEvent.click(screen.getByTestId('order-cart-checkout'))

      expect(view.emitted('checkout')).toBeUndefined()
    })

    it('should mark a line that is no longer on offer and not let the cart be ordered', () => {
      renderCart([{ ...cola, available: null, problem: 'unavailable' }])

      expect(screen.getByTestId('order-cart-problem')).toHaveTextContent(
        'pages.orders.cart.unavailable',
      )
      expect(screen.getByTestId('order-cart-checkout')).toBeDisabled()
    })

    it('should not offer more of a line that is no longer on offer', () => {
      renderCart([{ ...cola, available: null, problem: 'unavailable' }])

      expect(screen.getByTestId('order-cart-more')).toBeDisabled()
      // it can still be taken out
      expect(screen.getByTestId('order-cart-less')).toBeEnabled()
    })

    it('should let the cart be ordered again once the marked line is taken out', async () => {
      const view = renderCart([
        cola,
        { ...menu, quantity: 4, available: 3, problem: 'stock' },
      ])

      await view.rerender({ rows: [cola] })

      expect(screen.getByTestId('order-cart-checkout')).toBeEnabled()
    })
  })

  // the counter sells from a cart of its own, with a button per payment method
  describe('without the checkout', () => {
    it('should show the lines and the total but no checkout button', () => {
      renderCart([cola, menu], { enableCheckout: false })

      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(2)
      expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
        'currency 10',
      )
      expect(
        screen.queryByTestId('order-cart-checkout'),
      ).not.toBeInTheDocument()
    })

    it('should still change the quantities', async () => {
      const view = renderCart([cola], { enableCheckout: false })

      await userEvent.click(screen.getByTestId('order-cart-more'))

      expect(view.emitted('quantity')).toEqual([[OrderLineKind.ITEM, 1, 3]])
    })
  })

  // e.g. while the counter sells it
  describe('disabled', () => {
    it('should not let a quantity be changed or a line be taken out', async () => {
      const view = renderCart([cola], { enableCheckout: false, disabled: true })

      expect(screen.getByTestId('order-cart-less')).toBeDisabled()
      expect(screen.getByTestId('order-cart-more')).toBeDisabled()
      expect(screen.getByTestId('button-delete')).toBeDisabled()
      await userEvent.click(screen.getByTestId('order-cart-more'))
      expect(view.emitted('quantity')).toBeUndefined()
    })

    it('should still show the lines and the total', () => {
      renderCart([cola, menu], { disabled: true })

      expect(screen.getAllByTestId('order-cart-row')).toHaveLength(2)
      expect(screen.getByTestId('order-cart-total')).toHaveTextContent(
        'currency 10',
      )
    })
  })
})
