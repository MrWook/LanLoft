// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { CartRow } from '~/utils/orderCart'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderCartBar from './OrderCartBar.vue'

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

const renderBar = (rows: readonly CartRow[] = [cola, menu]) =>
  renderComponent(OrderCartBar, {
    props: { rows },
    global: {
      mocks: {
        // with the parameters, so the spec sees the count the bar puts into the text
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })

describe('OrderCartBar', () => {
  // the region is there before its text, so the first add is announced as well
  it('should mount the live region empty and fill it right after', async () => {
    renderBar()

    const summary = screen.getByTestId('order-cart-bar-summary')
    expect(summary).toHaveAttribute('aria-live', 'polite')
    expect(summary).toBeEmptyDOMElement()
    await nextTick()
    expect(summary).toHaveTextContent('pages.orders.cartBar.summary')
  })

  it('should count the pieces and show the total', async () => {
    renderBar()
    await nextTick()

    const summary = screen.getByTestId('order-cart-bar-summary')
    expect(summary).toHaveTextContent(
      'pages.orders.cartBar.summary {"count":3}',
    )
    expect(summary).toHaveTextContent('currency 10')
    expect(summary).toHaveAttribute('aria-live', 'polite')
  })

  it('should follow a changed cart', async () => {
    const view = renderBar([cola])
    await nextTick()

    expect(screen.getByTestId('order-cart-bar-summary')).toHaveTextContent(
      'pages.orders.cartBar.summary {"count":2}',
    )

    await view.rerender({ rows: [{ ...cola, quantity: 3 }, menu] })

    expect(screen.getByTestId('order-cart-bar-summary')).toHaveTextContent(
      'pages.orders.cartBar.summary {"count":4}',
    )
    expect(screen.getByTestId('order-cart-bar-summary')).toHaveTextContent(
      'currency 12.5',
    )
  })

  it('should ask to show the cart', async () => {
    const view = renderBar()

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.orders.cartBar.show' }),
    )

    expect(view.emitted('show')).toEqual([[]])
  })
})
