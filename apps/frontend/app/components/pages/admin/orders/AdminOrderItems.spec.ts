// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  AdminOrderCatalogPayload,
  AdminOrderItem,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import AdminOrderItems from './AdminOrderItems.vue'

const { apiRemoveItem } = vi.hoisted(() => ({ apiRemoveItem: vi.fn() }))
// the permissions are the real ones, only the requests are replaced
vi.mock(
  '~/composables/pages/admin/useOrderCatalogAdmin',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('~/composables/pages/admin/useOrderCatalogAdmin')
      >()
    return { default: () => ({ ...actual.default(), apiRemoveItem }) }
  },
)

// Shows whether it is mounted, which item the table handed to it once opened, and lets a test emit its event
const DialogOrderItem = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object as () => { name: string } | null, default: null },
  },
  emits: ['saved', 'update:modelValue'],
  setup: (props, { emit }) => {
    const saved = () => {
      emit('saved')
    }
    return () =>
      h('div', [
        'item dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-order-item' }, [
              props.data ? `edit ${props.data.name}` : 'add',
              h('button', { onClick: saved }, 'dialog saved'),
            ])
          : null,
      ])
  },
})

// VImg loads nothing in jsdom, so the stub shows the address it was given
const ImageWithFallback = defineComponent({
  props: { src: { type: String, default: '' } },
  setup: (props) => () => h('img', { src: props.src, alt: '' }),
})

const cola: AdminOrderItem = {
  id: 1,
  name: 'Cola',
  description: '0,5 l',
  price: 250,
  stock: 12,
  minStock: null,
  restockAlertedAt: null,
  imagePath: '/files/cola.png',
  tagIds: [],
  isActive: true,
}
const pizza: AdminOrderItem = {
  id: 2,
  name: 'Pizza',
  description: '',
  price: 600,
  stock: null,
  minStock: null,
  restockAlertedAt: null,
  imagePath: null,
  tagIds: [],
  isActive: true,
}
const chips: AdminOrderItem = {
  id: 3,
  name: 'Chips',
  description: '',
  price: 150,
  stock: 0,
  minStock: null,
  restockAlertedAt: null,
  imagePath: null,
  tagIds: [],
  isActive: false,
}

const createCatalog = (
  items: AdminOrderItem[] = [cola, pizza, chips],
): AdminOrderCatalogPayload => ({
  items,
  bundles: [],
  paymentMethods: [],
})

const renderTable = (catalog = createCatalog()) =>
  renderComponent(AdminOrderItems, {
    props: { catalog },
    global: { stubs: { DialogOrderItem, ImageWithFallback } },
  })

const getRow = (name: string) => {
  return screen.getByRole('cell', { name }).closest('tr')!
}

const deleteChips = async () => {
  await userEvent.click(within(getRow('Chips')).getByTestId('button-delete'))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('AdminOrderItems', () => {
  beforeEach(() => {
    apiRemoveItem.mockReset().mockResolvedValue(true)
  })

  describe('table', () => {
    it('should show a row for every item, the ones switched off too', () => {
      renderTable()

      expect(screen.getByRole('cell', { name: 'Cola' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'Pizza' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'Chips' })).toBeInTheDocument()
      // a row of the header and one for each item
      expect(screen.getAllByRole('row')).toHaveLength(4)
    })

    it('should show the price in euros', () => {
      renderTable()

      expect(getRow('Cola')).toHaveTextContent('currency 2.5')
      expect(getRow('Pizza')).toHaveTextContent('currency 6')
      expect(getRow('Chips')).toHaveTextContent('currency 1.5')
    })

    it('should show the stock, unlimited when there is none and 0 for sold out', () => {
      renderTable()

      expect(
        within(getRow('Cola')).getByTestId('item-stock'),
      ).toHaveTextContent(/^12$/)
      expect(
        within(getRow('Pizza')).getByTestId('item-stock'),
      ).toHaveTextContent('pages.ordersAdmin.items.unlimited')
      expect(
        within(getRow('Chips')).getByTestId('item-stock'),
      ).toHaveTextContent(/^0$/)
    })

    it('should mark an item whose restock alert went out as short', () => {
      renderTable(
        createCatalog([
          { ...cola, minStock: 20, restockAlertedAt: '2026-11-30T18:30:00Z' },
          pizza,
        ]),
      )

      expect(
        within(getRow('Cola')).getByTestId('item-short'),
      ).toHaveTextContent('pages.ordersAdmin.items.short')
      expect(within(getRow('Pizza')).queryByTestId('item-short')).toBeNull()
    })

    it('should show the image of an item that has one', () => {
      renderTable()

      expect(within(getRow('Cola')).getByTestId('item-image')).toHaveAttribute(
        'src',
        'http://localhost:3000/public/files/cola.png',
      )
      expect(
        within(getRow('Pizza')).queryByTestId('item-image'),
      ).not.toBeInTheDocument()
    })

    it('should show whether an item is on offer', () => {
      renderTable()

      expect(getRow('Cola')).toHaveTextContent(
        'pages.ordersAdmin.items.isActive',
      )
      expect(getRow('Chips')).toHaveTextContent(
        'pages.ordersAdmin.items.isInactive',
      )
      expect(getRow('Chips')).not.toHaveTextContent(
        /pages\.ordersAdmin\.items\.isActive/,
      )
    })

    // an item on offer with nothing left reads as on offer otherwise, though nobody can order it
    it('should show an item on offer with no stock left as sold out', () => {
      renderTable(createCatalog([cola, { ...chips, isActive: true }]))

      expect(
        within(getRow('Chips')).getByTestId('item-status'),
      ).toHaveTextContent('pages.ordersAdmin.items.soldOut')
      expect(
        within(getRow('Cola')).getByTestId('item-status'),
      ).toHaveTextContent('pages.ordersAdmin.items.isActive')
    })

    it('should show no pagination below the few items of a LAN party', () => {
      renderTable()

      expect(document.querySelector('.v-data-table-footer')).toBeNull()
    })

    it('should show the items it is given again when the catalog changes', async () => {
      const view = renderTable()

      await view.rerender({ catalog: createCatalog([pizza]) })

      expect(screen.queryByRole('cell', { name: 'Cola' })).toBeNull()
      expect(screen.getByRole('cell', { name: 'Pizza' })).toBeInTheDocument()
    })
  })

  describe('without the permission to edit the catalog', () => {
    beforeEach(() => {
      grantPermissions('ordersCatalogList')
    })

    it('should show no add, edit or delete button', () => {
      renderTable()

      expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
      expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
      expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
      expect(
        screen.queryByText('pages.ordersAdmin.actions'),
      ).not.toBeInTheDocument()
    })

    it('should not mount the dialog', () => {
      renderTable()

      expect(screen.queryByText('item dialog mounted')).not.toBeInTheDocument()
    })
  })

  describe('with the permission to edit the catalog', () => {
    beforeEach(() => {
      grantPermissions('ordersCatalogList', 'ordersCatalogEdit')
    })

    it('should show an add button and an edit and a delete button for every item', () => {
      renderTable()

      expect(screen.getByTestId('dialog-open-add')).toHaveTextContent('add')
      expect(table().getAllByTestId('button-edit')).toHaveLength(3)
      expect(table().getAllByTestId('button-delete')).toHaveLength(3)
      expect(screen.getByText('pages.ordersAdmin.actions')).toBeInTheDocument()
    })

    it('should open the dialog for a new item with the add button', async () => {
      renderTable()
      expect(screen.queryByTestId('dialog-order-item')).toBeNull()

      await userEvent.click(screen.getByTestId('dialog-open-add'))

      expect(screen.getByTestId('dialog-order-item')).toHaveTextContent('add')
    })

    it('should open the dialog for the item of the row with its edit button', async () => {
      renderTable()

      await userEvent.click(within(getRow('Pizza')).getByTestId('button-edit'))

      expect(screen.getByTestId('dialog-order-item')).toHaveTextContent(
        'edit Pizza',
      )
    })

    it('should open the dialog for a new item after one was edited', async () => {
      renderTable()
      await userEvent.click(within(getRow('Pizza')).getByTestId('button-edit'))

      await userEvent.click(screen.getByTestId('dialog-open-add'))

      expect(screen.getByTestId('dialog-order-item')).toHaveTextContent('add')
      expect(screen.getByTestId('dialog-order-item')).not.toHaveTextContent(
        'edit',
      )
    })

    it('should say the catalog changed when the dialog saved an item', async () => {
      const view = renderTable()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(
        screen.getByRole('button', { name: 'dialog saved' }),
      )

      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should ask before it deletes an item', async () => {
      const view = renderTable()

      await userEvent.click(
        within(getRow('Chips')).getByTestId('button-delete'),
      )

      expect(
        await screen.findByRole('button', { name: 'form.delete' }),
      ).toBeVisible()
      expect(apiRemoveItem).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should delete the item once confirmed and say the catalog changed', async () => {
      const view = renderTable()

      await deleteChips()

      expect(apiRemoveItem).toHaveBeenCalledExactlyOnceWith(3)
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should not delete the item when the confirmation is canceled', async () => {
      const view = renderTable()
      await userEvent.click(
        within(getRow('Chips')).getByTestId('button-delete'),
      )

      await userEvent.click(
        await screen.findByRole('button', { name: 'form.cancel' }),
      )

      expect(apiRemoveItem).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should not say the catalog changed when the item could not be deleted', async () => {
      apiRemoveItem.mockResolvedValue(null)
      const view = renderTable()

      await deleteChips()

      expect(apiRemoveItem).toHaveBeenCalledExactlyOnceWith(3)
      expect(view.emitted('changed')).toBeUndefined()
    })
  })
})
