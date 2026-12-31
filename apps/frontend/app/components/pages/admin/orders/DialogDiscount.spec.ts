// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { tz } from '@date-fns/tz'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogDiscount from './DialogDiscount.vue'

const { apiSaveDiscount } = vi.hoisted(() => ({
  apiSaveDiscount: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrderCatalogAdmin', () => ({
  default: () => ({ apiSaveDiscount }),
}))
// the party sits in Berlin, whatever zone the machine of the test runs in
vi.mock('~/composables/useTimeZone', () => ({
  default: () => ({
    timeZone: { value: 'Europe/Berlin' },
    inTimeZone: { value: tz('Europe/Berlin') },
  }),
}))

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
  kind: DiscountKind.FIXED_PRICE,
  value: 150,
  startsAt: '2019-11-22T09:00:00.000Z',
  endsAt: '2019-11-24T17:00:00.000Z',
  dailyFrom: '22:00',
  dailyUntil: '23:00',
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
}

const labels = 'pages.ordersAdmin.discounts'
const getField = (name: string) => screen.getByLabelText(`${labels}.${name}`)
const getSubmit = (name = 'form.submit') => screen.getByRole('button', { name })

const renderDialog = (
  data: Discount | null = null,
  shownCatalog: AdminOrderCatalogPayload = catalog,
) =>
  renderComponent(DialogDiscount, {
    props: { modelValue: true, data, catalog: shownCatalog },
  })

const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  await userEvent.type(field, value)
}
// the browser's own pickers can't be typed into, so the value is set as a picker does
const setTime = async (name: string, value: string) => {
  await fireEvent.update(getField(name), value)
}
const pick = async (name: string, option: string) => {
  await userEvent.click(
    screen.getByRole('combobox', { name: `${labels}.${name}` }),
  )
  await userEvent.click(await screen.findByText(option))
}

describe('DialogDiscount', () => {
  beforeEach(() => {
    apiSaveDiscount.mockReset().mockResolvedValue({ id: 9 })
  })

  it('creates a daily discount for a tag', async () => {
    const view = renderDialog()
    await screen.findByText(`${labels}.header`)

    await type('name', 'Coffee hour')
    await type('value', '50')
    await setTime('startsAt', '2019-11-22T10:00')
    await setTime('endsAt', '2019-11-24T18:00')
    await setTime('dailyFrom', '03:00')
    await setTime('dailyUntil', '06:00')
    await pick('tags', 'pages.orders.tags.caffeine')
    await userEvent.click(getSubmit())

    expect(apiSaveDiscount).toHaveBeenCalledExactlyOnceWith(
      {
        name: 'Coffee hour',
        kind: DiscountKind.PERCENT,
        value: 50,
        startsAt: '2019-11-22T09:00:00.000Z',
        endsAt: '2019-11-24T17:00:00.000Z',
        dailyFrom: '03:00',
        dailyUntil: '06:00',
        isActive: true,
        targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 3 }],
      },
      undefined,
    )
    expect(view.emitted('saved')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should send a fixed price typed with a comma for a bundle, all day', async () => {
    renderDialog()
    await screen.findByText(`${labels}.header`)

    await type('name', 'Pizza night')
    await pick('kind', `${labels}.kinds.fixedPrice`)
    await type('value', '6,50')
    await setTime('startsAt', '2019-11-22T10:00')
    await setTime('endsAt', '2019-11-22T12:00')
    await pick('bundles', 'Pizza menu')
    await userEvent.click(getSubmit())

    expect(apiSaveDiscount).toHaveBeenCalledExactlyOnceWith(
      {
        name: 'Pizza night',
        kind: DiscountKind.FIXED_PRICE,
        value: 650,
        startsAt: '2019-11-22T09:00:00.000Z',
        endsAt: '2019-11-22T11:00:00.000Z',
        dailyFrom: null,
        dailyUntil: null,
        isActive: true,
        targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 }],
      },
      undefined,
    )
  })

  it('should not save a discount without a target', async () => {
    const view = renderDialog()
    await screen.findByText(`${labels}.header`)

    await type('name', 'Coffee hour')
    await type('value', '50')
    await setTime('startsAt', '2019-11-22T10:00')
    await setTime('endsAt', '2019-11-24T18:00')
    await userEvent.click(getSubmit())

    expect(
      await screen.findByText(`${labels}.validation.targetsRequired`),
    ).toBeInTheDocument()
    expect(apiSaveDiscount).not.toHaveBeenCalled()
    expect(view.emitted('saved')).toBeUndefined()
  })

  it('should not save a percentage above 100', async () => {
    renderDialog()
    await screen.findByText(`${labels}.header`)

    await type('name', 'Coffee hour')
    await type('value', '120')
    await setTime('startsAt', '2019-11-22T10:00')
    await setTime('endsAt', '2019-11-24T18:00')
    await pick('items', 'Cola')
    await userEvent.click(getSubmit())

    expect(
      await screen.findByText(`${labels}.validation.percentInvalid`),
    ).toBeInTheDocument()
    expect(apiSaveDiscount).not.toHaveBeenCalled()
  })

  it('should fill the form from the discount and change it by its id', async () => {
    renderDialog(happyHour)
    await screen.findByText(`${labels}.editHeader`)

    expect(getField('name')).toHaveValue('Happy hour')
    expect(getField('value')).toHaveValue('1.50')
    expect(getField('startsAt')).toHaveValue('2019-11-22T10:00')
    expect(getField('endsAt')).toHaveValue('2019-11-24T18:00')
    expect(getField('dailyFrom')).toHaveValue('22:00')
    expect(getField('dailyUntil')).toHaveValue('23:00')
    expect(screen.getByText('Cola')).toBeVisible()

    await type('name', 'Late hour')
    await userEvent.click(getSubmit('form.edit'))

    expect(apiSaveDiscount).toHaveBeenCalledExactlyOnceWith(
      {
        name: 'Late hour',
        kind: DiscountKind.FIXED_PRICE,
        value: 150,
        startsAt: '2019-11-22T09:00:00.000Z',
        endsAt: '2019-11-24T17:00:00.000Z',
        dailyFrom: '22:00',
        dailyUntil: '23:00',
        isActive: true,
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
      },
      5,
    )
  })

  it('should check the value again when the kind changes', async () => {
    renderDialog()
    await screen.findByText(`${labels}.header`)

    await pick('kind', `${labels}.kinds.fixedPrice`)
    await type('value', '6,50')
    expect(
      screen.queryByText('pages.ordersAdmin.validation.priceInvalid'),
    ).not.toBeInTheDocument()

    // A price with cents is no whole percentage
    await pick('kind', `${labels}.kinds.percent`)

    expect(
      await screen.findByText(`${labels}.validation.percentInvalid`),
    ).toBeInTheDocument()
  })

  it('should keep the item and bundle targets the catalog it shows does not know, and drop an unknown tag, when it saves', async () => {
    const [cola] = catalog.items
    const [pizzaMenu] = catalog.bundles
    // The delete of an item or bundle takes its targets along, so another admin added item 3 and bundle 9 after this
    // catalog loaded, whatever their ids. The tags are fixed, so tag 999 is gone.
    renderDialog(
      {
        ...happyHour,
        targets: [
          { kind: DiscountTargetKind.ITEM, targetId: 1 },
          { kind: DiscountTargetKind.ITEM, targetId: 3 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 9 },
          { kind: DiscountTargetKind.ITEM_TAG, targetId: 3 },
          { kind: DiscountTargetKind.ITEM_TAG, targetId: 999 },
        ],
      },
      {
        ...catalog,
        items: [cola, { ...cola, id: 5, name: 'Water' }],
        bundles: [pizzaMenu, { ...pizzaMenu, id: 12, name: 'Burger menu' }],
      },
    )
    await screen.findByText(`${labels}.editHeader`)

    // An unknown item would show as a chip of its bare id
    expect(screen.queryByText('9')).not.toBeInTheDocument()

    await userEvent.click(getSubmit('form.edit'))

    expect(apiSaveDiscount).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        targets: [
          { kind: DiscountTargetKind.ITEM, targetId: 1 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 },
          { kind: DiscountTargetKind.ITEM_TAG, targetId: 3 },
          { kind: DiscountTargetKind.ITEM, targetId: 3 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 9 },
        ],
      }) as unknown,
      5,
    )
  })

  it('should keep every item and bundle target when it opens with an empty catalog', async () => {
    const targets = [
      { kind: DiscountTargetKind.ITEM, targetId: 1 },
      { kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 },
    ]
    renderDialog(
      { ...happyHour, targets },
      { items: [], bundles: [], paymentMethods: [] },
    )
    await screen.findByText(`${labels}.editHeader`)

    await userEvent.click(getSubmit('form.edit'))

    expect(apiSaveDiscount).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ targets }) as unknown,
      5,
    )
  })
})
