// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { ShoppingListPayload } from '@repo/shared/src/api/admin/orders/shoppingList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import AdminOrderShoppingList from './AdminOrderShoppingList.vue'

const { apiShoppingList, apiRestock } = vi.hoisted(() => ({
  apiShoppingList: vi.fn(),
  apiRestock: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrdersAdmin', async (importOriginal) => {
  const { default: useOrdersAdmin } =
    await importOriginal<
      typeof import('~/composables/pages/admin/useOrdersAdmin')
    >()
  return {
    default: () => ({ ...useOrdersAdmin(), apiShoppingList, apiRestock }),
  }
})

const list: ShoppingListPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      stock: 2,
      minStock: 10,
      restockAlertedAt: '2026-11-30T18:30:00.000Z',
      toBuy: 14,
    },
    {
      id: 2,
      name: 'Chips',
      stock: 0,
      minStock: 5,
      restockAlertedAt: null,
      toBuy: 5,
    },
  ],
}

const renderList = () => renderAsyncComponent(AdminOrderShoppingList)
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.trim())

describe('AdminOrderShoppingList', () => {
  beforeEach(() => {
    grantPermissions('ordersShoppingList', 'ordersRestock')
    apiShoppingList.mockReset().mockResolvedValue(list)
    apiRestock.mockReset().mockResolvedValue({ stock: 16 })
  })

  it('should list the items with stock, minimum, short since and quantity to buy', async () => {
    await renderList()

    const rows = screen.getAllByTestId('shopping-list-row')
    expect(rows).toHaveLength(2)
    // the time is shown through $d, which the specs render as format name and ISO date
    expect(cells(rows[0]).slice(0, 5)).toEqual([
      'Cola',
      '2',
      '10',
      'dateDayTime 2026-11-30T18:30:00.000Z',
      '14',
    ])
    expect(cells(rows[1]).slice(0, 5)).toEqual(['Chips', '0', '5', '', '5'])
  })

  it('should prefill the field with the quantity to buy', async () => {
    await renderList()

    expect(
      screen
        .getAllByTestId('shopping-list-quantity')
        .map((field) => within(field).getByRole('spinbutton')),
    ).toEqual([
      expect.objectContaining({ value: '14' }),
      expect.objectContaining({ value: '5' }),
    ])
  })

  it('should prefill a shortage above the limit with the limit, so it can be sent', async () => {
    apiShoppingList.mockResolvedValue({
      items: [{ ...list.items[0], minStock: 20000, toBuy: 19998 }],
    })
    await renderList()

    expect(
      within(screen.getByTestId('shopping-list-quantity')).getByRole(
        'spinbutton',
      ),
    ).toHaveValue(10000)
    await userEvent.click(screen.getByTestId('shopping-list-bought'))

    expect(apiRestock).toHaveBeenCalledExactlyOnceWith(1, 10000)
  })

  it('should say that there is nothing to buy', async () => {
    apiShoppingList.mockResolvedValue({ items: [] })

    await renderList()

    expect(screen.getByTestId('shopping-list-empty')).toHaveTextContent(
      'pages.ordersAdmin.shoppingList.empty',
    )
  })

  it('should send the quantity of the field on "Bought" and load the list again', async () => {
    await renderList()
    const field = within(
      screen.getAllByTestId('shopping-list-quantity')[0],
    ).getByRole('spinbutton')
    await userEvent.clear(field)
    await userEvent.type(field, '12')
    apiShoppingList.mockResolvedValue({ items: [list.items[1]] })

    await userEvent.click(screen.getAllByTestId('shopping-list-bought')[0])
    await flushPromises()

    expect(apiRestock).toHaveBeenCalledExactlyOnceWith(1, 12)
    expect(apiShoppingList).toHaveBeenCalledTimes(2)
    expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(1)
  })

  it('should send the prefilled quantity when the field was not changed', async () => {
    await renderList()

    await userEvent.click(screen.getAllByTestId('shopping-list-bought')[1])

    expect(apiRestock).toHaveBeenCalledExactlyOnceWith(2, 5)
  })

  it('should not send a quantity the body refuses', async () => {
    await renderList()
    const field = within(
      screen.getAllByTestId('shopping-list-quantity')[0],
    ).getByRole('spinbutton')
    await userEvent.clear(field)

    expect(screen.getAllByTestId('shopping-list-bought')[0]).toBeDisabled()
    await userEvent.type(field, '0')
    expect(screen.getAllByTestId('shopping-list-bought')[0]).toBeDisabled()
    expect(apiRestock).not.toHaveBeenCalled()
  })

  it('should keep the list when the restock fails', async () => {
    apiRestock.mockResolvedValue(null)
    await renderList()

    await userEvent.click(screen.getAllByTestId('shopping-list-bought')[0])
    await flushPromises()

    expect(apiShoppingList).toHaveBeenCalledOnce()
    expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(2)
  })

  it('should show no button and no field without the permission to restock', async () => {
    grantPermissions('ordersShoppingList')

    await renderList()

    expect(screen.queryAllByTestId('shopping-list-bought')).toEqual([])
    expect(screen.queryAllByTestId('shopping-list-quantity')).toEqual([])
    expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(2)
  })

  describe('refreshing', () => {
    it('should forget what was typed for an item restocked elsewhere', async () => {
      await renderList()
      const field = within(
        screen.getAllByTestId('shopping-list-quantity')[0],
      ).getByRole('spinbutton')
      await userEvent.clear(field)
      await userEvent.type(field, '3')
      apiShoppingList.mockResolvedValue({ items: [list.items[1]] })
      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()
      apiShoppingList.mockResolvedValue({
        items: [{ ...list.items[0], toBuy: 8 }, list.items[1]],
      })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(
        within(screen.getAllByTestId('shopping-list-quantity')[0]).getByRole(
          'spinbutton',
        ),
      ).toHaveValue(8)
    })

    it('should load the list again on a live update of the orders', async () => {
      await renderList()
      apiShoppingList.mockResolvedValue({ items: [list.items[0]] })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(apiShoppingList).toHaveBeenCalledTimes(2)
      expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(1)
    })

    it('should not load the list again on a live update of another topic', async () => {
      await renderList()

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(apiShoppingList).toHaveBeenCalledOnce()
    })

    it('should keep the list shown when a reload fails', async () => {
      await renderList()
      apiShoppingList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(2)
    })

    // an empty list would read as nothing to buy
    it('should show the failed load in place of the list when the first load fails', async () => {
      apiShoppingList.mockResolvedValue(null)

      await renderList()

      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('shopping-list')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('shopping-list-empty'),
      ).not.toBeInTheDocument()
    })

    it('should show the list after a retry', async () => {
      apiShoppingList.mockResolvedValue(null)
      await renderList()
      apiShoppingList.mockResolvedValue(list)

      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
      expect(screen.getAllByTestId('shopping-list-row')).toHaveLength(2)
    })
  })
})
