// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { type OrderLine } from '@repo/shared/src/api/general/orders/orderList.schema'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderLines from './OrderLines.vue'

const cola: OrderLine = {
  id: 1,
  kind: OrderLineKind.ITEM,
  itemId: 1,
  itemGroupId: null,
  name: 'Cola',
  price: 250,
  quantity: 2,
  contents: null,
}
const menu: OrderLine = {
  id: 2,
  kind: OrderLineKind.BUNDLE,
  itemId: null,
  itemGroupId: 4,
  name: 'Menü',
  price: 500,
  quantity: 1,
  contents: [
    { itemId: 1, name: 'Cola', quantity: 1 },
    { itemId: 2, name: 'Chips', quantity: 2 },
  ],
}

const renderLines = (lines: OrderLine[]) =>
  renderComponent(OrderLines, { props: { lines } })

describe('OrderLines', () => {
  it('should show the quantity and the name of a line', () => {
    renderLines([cola])

    const lines = screen.getAllByTestId('order-line')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveTextContent('2× Cola')
  })

  it('should show the lines in the order they were given', () => {
    renderLines([menu, cola])

    expect(
      screen
        .getAllByTestId('order-line-name')
        .map((name) => name.textContent?.trim()),
    ).toEqual(['1× Menü', '2× Cola'])
  })

  it('should show what is in a bundle below it', () => {
    renderLines([menu])

    const contents = within(screen.getByTestId('order-line')).getAllByTestId(
      'order-line-content',
    )
    expect(contents.map((content) => content.textContent?.trim())).toEqual([
      '1× Cola',
      '2× Chips',
    ])
  })

  it('should show no contents for an item', () => {
    renderLines([cola])

    expect(screen.queryByTestId('order-line-content')).not.toBeInTheDocument()
  })

  // the line of a deleted bundle has no ids left, its contents are what tells it was one
  it('should show the contents of a bundle that was deleted since', () => {
    renderLines([{ ...menu, itemGroupId: null }])

    expect(screen.getAllByTestId('order-line-content')).toHaveLength(2)
  })

  it('should show nothing for an order without lines', () => {
    renderLines([])

    expect(screen.queryByTestId('order-line')).not.toBeInTheDocument()
  })
})
