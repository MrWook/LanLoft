// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  AdminOrderBundle,
  AdminOrderCatalogPayload,
  AdminOrderItem,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import AdminOrderBundles from './AdminOrderBundles.vue'

const { apiRemoveBundle } = vi.hoisted(() => ({ apiRemoveBundle: vi.fn() }))
// the permissions are the real ones, only the requests are replaced
vi.mock(
  '~/composables/pages/admin/useOrderCatalogAdmin',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('~/composables/pages/admin/useOrderCatalogAdmin')
      >()
    return { default: () => ({ ...actual.default(), apiRemoveBundle }) }
  },
)

// Shows whether it is mounted, which bundle the table handed to it once opened and which items it offers, and lets a
// test emit its event
const DialogOrderBundle = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object as () => { name: string } | null, default: null },
    items: { type: Array as () => AdminOrderItem[], default: () => [] },
  },
  emits: ['saved', 'update:modelValue'],
  setup: (props, { emit }) => {
    const saved = () => {
      emit('saved')
    }
    return () =>
      h('div', [
        'bundle dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-order-bundle' }, [
              props.data ? `edit ${props.data.name}` : 'add',
              ` items ${props.items.map((item) => item.name).join(',')}`,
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

const createItem = (id: number, name: string): AdminOrderItem => ({
  id,
  name,
  description: '',
  price: 250,
  stock: null,
  minStock: null,
  restockAlertedAt: null,
  imagePath: null,
  tagIds: [],
  isActive: true,
})
const items = [createItem(1, 'Cola'), createItem(2, 'Pizza')]

const menu: AdminOrderBundle = {
  id: 5,
  name: 'Menü',
  description: 'Pizza und Cola',
  price: 750,
  imagePath: '/files/menu.png',
  isActive: true,
  contents: [
    { itemId: 1, name: 'Cola', quantity: 2 },
    { itemId: 2, name: 'Pizza', quantity: 1 },
  ],
}
const snack: AdminOrderBundle = {
  id: 6,
  name: 'Snack',
  description: '',
  price: 300,
  imagePath: null,
  isActive: false,
  contents: [{ itemId: 2, name: 'Pizza', quantity: 1 }],
}

const createCatalog = (
  bundles: AdminOrderBundle[] = [menu, snack],
): AdminOrderCatalogPayload => ({
  items,
  bundles,
  paymentMethods: [],
})

const renderTable = (catalog = createCatalog()) =>
  renderComponent(AdminOrderBundles, {
    props: { catalog },
    global: { stubs: { DialogOrderBundle, ImageWithFallback } },
  })

const getRow = (name: string) => {
  return screen.getByRole('cell', { name }).closest('tr')!
}

const deleteSnack = async () => {
  await userEvent.click(within(getRow('Snack')).getByTestId('button-delete'))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('AdminOrderBundles', () => {
  beforeEach(() => {
    apiRemoveBundle.mockReset().mockResolvedValue(true)
  })

  describe('table', () => {
    it('should show a row for every bundle, the ones switched off too', () => {
      renderTable()

      expect(screen.getByRole('cell', { name: 'Menü' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'Snack' })).toBeInTheDocument()
      // a row of the header and one for each bundle
      expect(screen.getAllByRole('row')).toHaveLength(3)
    })

    it('should show the price in euros', () => {
      renderTable()

      expect(getRow('Menü')).toHaveTextContent('currency 7.5')
      expect(getRow('Snack')).toHaveTextContent('currency 3')
    })

    it('should show what a bundle holds', () => {
      renderTable()

      expect(
        within(getRow('Menü')).getByTestId('bundle-contents'),
      ).toHaveTextContent('2× Cola, 1× Pizza')
      expect(
        within(getRow('Snack')).getByTestId('bundle-contents'),
      ).toHaveTextContent('1× Pizza')
    })

    it('should show the image of a bundle that has one', () => {
      renderTable()

      expect(
        within(getRow('Menü')).getByTestId('bundle-image'),
      ).toHaveAttribute('src', 'http://localhost:3000/public/files/menu.png')
      expect(
        within(getRow('Snack')).queryByTestId('bundle-image'),
      ).not.toBeInTheDocument()
    })

    it('should show whether a bundle is on offer', () => {
      renderTable()

      expect(getRow('Menü')).toHaveTextContent(
        'pages.ordersAdmin.bundles.isActive',
      )
      expect(getRow('Snack')).toHaveTextContent(
        'pages.ordersAdmin.bundles.isInactive',
      )
    })

    // two colas a menu, so one cola left can't fill it
    it('should show a bundle on offer as sold out when an item runs short of its quantity', () => {
      renderTable({
        ...createCatalog([menu, { ...snack, isActive: true }]),
        items: [{ ...createItem(1, 'Cola'), stock: 1 }, createItem(2, 'Pizza')],
      })

      expect(
        within(getRow('Menü')).getByTestId('bundle-status'),
      ).toHaveTextContent('pages.ordersAdmin.bundles.soldOut')
      expect(
        within(getRow('Snack')).getByTestId('bundle-status'),
      ).toHaveTextContent('pages.ordersAdmin.bundles.isActive')
    })

    it('should show no pagination below the few bundles of a LAN party', () => {
      renderTable()

      expect(document.querySelector('.v-data-table-footer')).toBeNull()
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

      expect(
        screen.queryByText('bundle dialog mounted'),
      ).not.toBeInTheDocument()
    })
  })

  describe('with the permission to edit the catalog', () => {
    beforeEach(() => {
      grantPermissions('ordersCatalogList', 'ordersCatalogEdit')
    })

    it('should show an add button and an edit and a delete button for every bundle', () => {
      renderTable()

      expect(screen.getByTestId('dialog-open-add')).toHaveTextContent('add')
      expect(table().getAllByTestId('button-edit')).toHaveLength(2)
      expect(table().getAllByTestId('button-delete')).toHaveLength(2)
    })

    it('should open the dialog for a new bundle, offering the items of the catalog', async () => {
      renderTable()

      await userEvent.click(screen.getByTestId('dialog-open-add'))

      expect(screen.getByTestId('dialog-order-bundle')).toHaveTextContent(
        'add items Cola,Pizza',
      )
    })

    it('should open the dialog for the bundle of the row with its edit button', async () => {
      renderTable()

      await userEvent.click(within(getRow('Menü')).getByTestId('button-edit'))

      expect(screen.getByTestId('dialog-order-bundle')).toHaveTextContent(
        'edit Menü items Cola,Pizza',
      )
    })

    it('should say the catalog changed when the dialog saved a bundle', async () => {
      const view = renderTable()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(
        screen.getByRole('button', { name: 'dialog saved' }),
      )

      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should ask before it deletes a bundle', async () => {
      const view = renderTable()

      await userEvent.click(
        within(getRow('Snack')).getByTestId('button-delete'),
      )

      expect(
        await screen.findByRole('button', { name: 'form.delete' }),
      ).toBeVisible()
      expect(apiRemoveBundle).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should delete the bundle once confirmed and say the catalog changed', async () => {
      const view = renderTable()

      await deleteSnack()

      expect(apiRemoveBundle).toHaveBeenCalledExactlyOnceWith(6)
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should not delete the bundle when the confirmation is canceled', async () => {
      const view = renderTable()
      await userEvent.click(
        within(getRow('Snack')).getByTestId('button-delete'),
      )

      await userEvent.click(
        await screen.findByRole('button', { name: 'form.cancel' }),
      )

      expect(apiRemoveBundle).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should not say the catalog changed when the bundle could not be deleted', async () => {
      apiRemoveBundle.mockResolvedValue(null)
      const view = renderTable()

      await deleteSnack()

      expect(apiRemoveBundle).toHaveBeenCalledExactlyOnceWith(6)
      expect(view.emitted('changed')).toBeUndefined()
    })
  })
})
