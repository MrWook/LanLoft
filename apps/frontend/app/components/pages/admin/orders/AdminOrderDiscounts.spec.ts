// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import AdminOrderDiscounts from './AdminOrderDiscounts.vue'

const { apiDiscounts, apiRemoveDiscount } = vi.hoisted(() => ({
  apiDiscounts: vi.fn(),
  apiRemoveDiscount: vi.fn(),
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
      default: () => ({ ...actual.default(), apiDiscounts, apiRemoveDiscount }),
    }
  },
)

// Shows which discount it was opened with and lets a test emit its event
const DialogDiscount = defineComponent({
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
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-discount' }, [
            props.data ? `edit ${props.data.name}` : 'add',
            h('button', { onClick: saved }, 'dialog saved'),
          ])
        : null
  },
})
// Shows the message it was handed to start from
const DialogAnnouncement = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    template: { type: String, default: null },
  },
  setup: (props) => () =>
    props.modelValue
      ? h('div', { 'data-testid': 'dialog-announcement' }, props.template)
      : null,
})

const catalog: AdminOrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: '',
      price: 250,
      stock: null,
      minStock: null,
      restockAlertedAt: null,
      imagePath: null,
      tagIds: [3],
      isActive: true,
    },
  ],
  bundles: [
    {
      id: 7,
      name: 'Pizza menu',
      description: '',
      price: 900,
      imagePath: null,
      contents: [],
      isActive: true,
    },
  ],
  paymentMethods: [],
}

const happyHour: Discount = {
  id: 5,
  name: 'Happy hour',
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: '2019-11-22T09:00:00.000Z',
  endsAt: '2019-11-24T17:00:00.000Z',
  dailyFrom: '22:00',
  dailyUntil: '23:00',
  isActive: true,
  targets: [
    { kind: DiscountTargetKind.ITEM, targetId: 1 },
    { kind: DiscountTargetKind.ITEM_TAG, targetId: 3 },
  ],
}
const pizzaNight: Discount = {
  id: 6,
  name: 'Pizza night',
  kind: DiscountKind.FIXED_PRICE,
  value: 650,
  startsAt: '2019-11-22T17:00:00.000Z',
  endsAt: '2019-11-22T21:00:00.000Z',
  dailyFrom: null,
  dailyUntil: null,
  isActive: false,
  targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 }],
}

const renderTable = () =>
  renderAsyncComponent(AdminOrderDiscounts, {
    props: { catalog },
    global: { stubs: { DialogDiscount, DialogAnnouncement } },
  })

const getRow = (name: string) => {
  return screen.getByRole('cell', { name }).closest('tr')!
}

describe('AdminOrderDiscounts', () => {
  beforeEach(() => {
    grantPermissions(
      'ordersCatalogList',
      'ordersCatalogEdit',
      'announcementsCreate',
    )
    apiDiscounts.mockReset().mockResolvedValue([happyHour, pizzaNight])
    apiRemoveDiscount.mockReset().mockResolvedValue(true)
    vi.mocked(useI18n().t).mockImplementation((key, named) =>
      translateWithParams(String(key), named),
    )
  })

  it('should list the discounts with their value, window and status', async () => {
    await renderTable()

    const happyRow = within(getRow('Happy hour'))
    expect(
      happyRow.getByText(
        'pages.ordersAdmin.discounts.percentValue {"value":20}',
      ),
    ).toBeVisible()
    expect(
      happyRow.getByText(
        'pages.ordersAdmin.discounts.daily {"from":"22:00","until":"23:00"}',
      ),
    ).toBeVisible()
    expect(happyRow.getByText('Cola, pages.orders.tags.caffeine')).toBeVisible()
    expect(happyRow.getByTestId('discount-status')).toHaveTextContent(
      'pages.ordersAdmin.discounts.active',
    )

    const pizzaRow = within(getRow('Pizza night'))
    expect(pizzaRow.getByText('Pizza menu')).toBeVisible()
    expect(pizzaRow.getByTestId('discount-status')).toHaveTextContent(
      'pages.ordersAdmin.discounts.inactive',
    )
  })

  it('should load the discounts again on a change of the orders', async () => {
    await renderTable()
    expect(getRow('Happy hour')).toBeVisible()

    apiDiscounts.mockResolvedValue([pizzaNight])
    publishLiveUpdate(LiveUpdateTopic.ORDERS)

    await vi.waitFor(() => {
      expect(screen.queryAllByText('Happy hour')).toHaveLength(0)
    })
    expect(getRow('Pizza night')).toBeVisible()
  })

  // an empty table would read as no discounts
  it('should show the failed load in place of the table when the first load fails, and the discounts after a retry', async () => {
    apiDiscounts.mockResolvedValue(null)
    await renderTable()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    apiDiscounts.mockResolvedValue([happyHour, pizzaNight])
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    await vi.waitFor(() => {
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })
    expect(getRow('Pizza night')).toBeVisible()
  })

  it('should keep the discounts shown when a reload fails', async () => {
    await renderTable()

    apiDiscounts.mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await vi.waitFor(() => {
      expect(apiDiscounts).toHaveBeenCalledTimes(2)
    })

    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(getRow('Happy hour')).toBeVisible()
  })

  it('should open the dialog to add and to edit, and reload after a save', async () => {
    await renderTable()

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    expect(screen.getByTestId('dialog-discount')).toHaveTextContent('add')
    await userEvent.click(screen.getByRole('button', { name: 'dialog saved' }))
    expect(apiDiscounts).toHaveBeenCalledTimes(2)

    await userEvent.click(
      within(getRow('Pizza night')).getByTestId('button-edit'),
    )
    expect(screen.getByTestId('dialog-discount')).toHaveTextContent(
      'edit Pizza night',
    )
  })

  it('should remove a discount once confirmed', async () => {
    await renderTable()

    await userEvent.click(
      within(getRow('Pizza night')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect(apiRemoveDiscount).toHaveBeenCalledExactlyOnceWith(6)
    expect(apiDiscounts).toHaveBeenCalledTimes(2)
  })

  it('prefills the announcement', async () => {
    await renderTable()

    await userEvent.click(
      within(getRow('Happy hour')).getByTestId('discount-announce'),
    )
    expect(screen.getByTestId('dialog-announcement')).toHaveTextContent(
      'pages.ordersAdmin.discounts.announcePercent {"name":"Happy hour","items":"Cola, pages.orders.tags.caffeine","value":20,"time":"23:00"}',
    )
  })

  it('should prefill a fixed price until the end of the window', async () => {
    await renderTable()

    await userEvent.click(
      within(getRow('Pizza night')).getByTestId('discount-announce'),
    )
    expect(screen.getByTestId('dialog-announcement')).toHaveTextContent(
      'pages.ordersAdmin.discounts.announceFixedPrice {"name":"Pizza night","items":"Pizza menu","price":"currency 6.5","time":"dateDayTime 2019-11-22T21:00:00.000Z"}',
    )
  })

  it('should offer the announcement only to whoever may send one', async () => {
    grantPermissions('ordersCatalogList', 'ordersCatalogEdit')
    await renderTable()

    expect(getRow('Happy hour')).toBeVisible()
    expect(screen.queryByTestId('discount-announce')).not.toBeInTheDocument()
  })
})
