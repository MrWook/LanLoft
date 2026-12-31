// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  AdminOrderCatalogPayload,
  AdminPaymentMethod,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import AdminOrderPaymentMethods from './AdminOrderPaymentMethods.vue'

const { apiRemovePaymentMethod } = vi.hoisted(() => ({
  apiRemovePaymentMethod: vi.fn(),
}))
// the permissions are the real ones, only the requests are replaced
vi.mock(
  '~/composables/pages/admin/useOrderCatalogAdmin',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('~/composables/pages/admin/useOrderCatalogAdmin')
      >()
    return {
      default: () => ({ ...actual.default(), apiRemovePaymentMethod }),
    }
  },
)

// Shows whether it is mounted, which payment method the table handed to it once opened, and lets a test emit its event
const DialogPaymentMethod = defineComponent({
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
        'payment method dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-payment-method' }, [
              props.data ? `edit ${props.data.name}` : 'add',
              h('button', { onClick: saved }, 'dialog saved'),
            ])
          : null,
      ])
  },
})

const cash: AdminPaymentMethod = {
  id: 1,
  name: 'Bar',
  isActive: true,
  kind: PaymentMethodKind.MANUAL,
}
const paypal: AdminPaymentMethod = {
  id: 2,
  name: 'PayPal',
  isActive: false,
  kind: PaymentMethodKind.MANUAL,
}

const createCatalog = (
  paymentMethods: AdminPaymentMethod[] = [cash, paypal],
): AdminOrderCatalogPayload => ({
  items: [],
  bundles: [],
  paymentMethods,
})

const renderTable = (catalog = createCatalog()) =>
  renderComponent(AdminOrderPaymentMethods, {
    props: { catalog },
    global: { stubs: { DialogPaymentMethod } },
  })

const getRow = (name: string) => {
  return screen.getByRole('cell', { name }).closest('tr')!
}

const deletePaypal = async () => {
  await userEvent.click(within(getRow('PayPal')).getByTestId('button-delete'))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('AdminOrderPaymentMethods', () => {
  beforeEach(() => {
    apiRemovePaymentMethod.mockReset().mockResolvedValue(true)
  })

  describe('table', () => {
    it('should show a row for every payment method, the ones switched off too', () => {
      renderTable()

      expect(screen.getByRole('cell', { name: 'Bar' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'PayPal' })).toBeInTheDocument()
      // a row of the header and one for each payment method
      expect(screen.getAllByRole('row')).toHaveLength(3)
    })

    it('should show whether a payment method is active', () => {
      renderTable()

      expect(getRow('Bar')).toHaveTextContent(
        'pages.ordersAdmin.paymentMethods.isActive',
      )
      expect(getRow('PayPal')).toHaveTextContent(
        'pages.ordersAdmin.paymentMethods.isInactive',
      )
    })

    it('should show the kind of every payment method', () => {
      renderTable(
        createCatalog([
          cash,
          { ...paypal, name: 'Guthaben', kind: PaymentMethodKind.BALANCE },
        ]),
      )

      expect(
        screen.getByRole('columnheader', {
          name: 'pages.ordersAdmin.paymentMethods.kind',
        }),
      ).toBeInTheDocument()
      expect(
        within(getRow('Bar')).getByTestId('payment-method-kind'),
      ).toHaveTextContent('pages.ordersAdmin.paymentMethods.kinds.manual')
      expect(
        within(getRow('Guthaben')).getByTestId('payment-method-kind'),
      ).toHaveTextContent('pages.ordersAdmin.paymentMethods.kinds.balance')
    })

    it('should show no pagination below the few payment methods of a LAN party', () => {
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
        screen.queryByText('payment method dialog mounted'),
      ).not.toBeInTheDocument()
    })
  })

  describe('with the permission to edit the catalog', () => {
    beforeEach(() => {
      grantPermissions('ordersCatalogList', 'ordersCatalogEdit')
    })

    it('should show an add button and an edit and a delete button for every payment method', () => {
      renderTable()

      expect(screen.getByTestId('dialog-open-add')).toHaveTextContent('add')
      expect(table().getAllByTestId('button-edit')).toHaveLength(2)
      expect(table().getAllByTestId('button-delete')).toHaveLength(2)
    })

    it('should open the dialog for a new payment method with the add button', async () => {
      renderTable()

      await userEvent.click(screen.getByTestId('dialog-open-add'))

      expect(screen.getByTestId('dialog-payment-method')).toHaveTextContent(
        'add',
      )
    })

    it('should open the dialog for the payment method of the row with its edit button', async () => {
      renderTable()

      await userEvent.click(within(getRow('PayPal')).getByTestId('button-edit'))

      expect(screen.getByTestId('dialog-payment-method')).toHaveTextContent(
        'edit PayPal',
      )
    })

    it('should say the catalog changed when the dialog saved a payment method', async () => {
      const view = renderTable()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(
        screen.getByRole('button', { name: 'dialog saved' }),
      )

      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should ask before it deletes a payment method', async () => {
      const view = renderTable()

      await userEvent.click(
        within(getRow('PayPal')).getByTestId('button-delete'),
      )

      expect(
        await screen.findByRole('button', { name: 'form.delete' }),
      ).toBeVisible()
      expect(apiRemovePaymentMethod).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should delete the payment method once confirmed and say the catalog changed', async () => {
      const view = renderTable()

      await deletePaypal()

      expect(apiRemovePaymentMethod).toHaveBeenCalledExactlyOnceWith(2)
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should not delete the payment method when the confirmation is canceled', async () => {
      const view = renderTable()
      await userEvent.click(
        within(getRow('PayPal')).getByTestId('button-delete'),
      )

      await userEvent.click(
        await screen.findByRole('button', { name: 'form.cancel' }),
      )

      expect(apiRemovePaymentMethod).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should not say the catalog changed when the payment method could not be deleted', async () => {
      apiRemovePaymentMethod.mockResolvedValue(null)
      const view = renderTable()

      await deletePaypal()

      expect(apiRemovePaymentMethod).toHaveBeenCalledExactlyOnceWith(2)
      expect(view.emitted('changed')).toBeUndefined()
    })
  })
})
