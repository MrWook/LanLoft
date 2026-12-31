// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import type useFoodRuns from '~/composables/pages/general/useFoodRuns'
import DialogFoodRun from './DialogFoodRun.vue'

const { create, edit, list } = vi.hoisted(() => ({
  create: vi.fn<ReturnType<typeof useFoodRuns>['create']>(),
  edit: vi.fn<ReturnType<typeof useFoodRuns>['edit']>(),
  list: vi.fn(),
}))
vi.mock('~/composables/pages/general/useFoodRuns', () => ({
  default: () => ({ create, edit }),
}))
vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: () => ({ list }),
}))

const luigi: Restaurant = {
  id: 2,
  name: 'Luigi',
  phone: '0123',
  updatedAt: '2026-11-24T19:00:00.000Z',
  menu: [
    { id: 1, name: 'Margherita', price: 950 },
    { id: 2, name: 'Salami', price: 1100 },
  ],
}

const pickLuigi = async () => {
  await userEvent.click(screen.getByLabelText(`${labels}.restaurant`))
  await userEvent.click(await screen.findByText('Luigi'))
}

const labels = 'pages.foodRuns.dialog'
const now = new Date('2026-11-24T12:00:00.000Z')

const run: GetFoodRunResponse = {
  id: 5,
  title: 'Pizza',
  description: 'Luigi',
  // The deadline passed already, an edit keeps it.
  deadline: '2026-11-24T11:00:00.000Z',
  status: FoodRunStatus.OPEN,
  host: { id: 1, displayName: 'Gordon' },
  orderedAt: null,
  deliveredAt: null,
  canManage: true,
  menu: [
    { id: 11, name: 'Margherita', price: 950, addedByUserId: null },
    { id: 12, name: 'Salami', price: 1100, addedByUserId: null },
  ],
  people: [],
  itemTotals: [],
  total: 0,
  restaurant: null,
}

const submit = async (name = 'form.submit') => {
  await userEvent.click(screen.getByRole('button', { name }))
}

const fillCreateForm = async (deadline: string) => {
  await userEvent.type(screen.getByLabelText(`${labels}.title`), ' Pizza ')
  await fireEvent.update(screen.getByLabelText(`${labels}.deadline`), deadline)
  await userEvent.click(screen.getByTestId('food-run-menu-add'))
  await userEvent.type(
    screen.getAllByLabelText(`${labels}.itemName`)[0],
    'Margherita',
  )
}

describe('DialogFoodRun', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    create.mockReset().mockResolvedValue(9)
    edit.mockReset().mockResolvedValue(true)
    list.mockReset().mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('the dialog converts euros to cents', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true },
    })

    await fillCreateForm('2026-11-25T20:00')
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemPrice`)[0],
      '9,50',
    )
    await submit()

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create).toHaveBeenCalledWith(
      {
        title: 'Pizza',
        description: '',
        deadline: '2026-11-25T19:00:00.000Z',
        menu: [{ name: 'Margherita', price: 950 }],
      },
      expect.any(Function),
    )
    expect(view.emitted('save')).toEqual([[9]])
  })

  it.each(['9.5', '12'])('takes the price %s as well', async (price) => {
    renderComponent(DialogFoodRun, { props: { modelValue: true } })

    await fillCreateForm('2026-11-25T20:00')
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemPrice`)[0],
      price,
    )
    await submit()

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create.mock.calls[0][0].menu[0].price).toBe(
      Math.round(Number(price) * 100),
    )
  })

  it.each(['9,999', 'abc', '-1', '1000,01'])(
    'refuses the price %s',
    async (price) => {
      renderComponent(DialogFoodRun, { props: { modelValue: true } })

      await fillCreateForm('2026-11-25T20:00')
      await userEvent.type(
        screen.getAllByLabelText(`${labels}.itemPrice`)[0],
        price,
      )
      await submit()

      expect(await screen.findByText(`${labels}.priceInvalid`)).toBeTruthy()
      expect(create).not.toHaveBeenCalled()
    },
  )

  // 49 clicks that each render a row take a few seconds alone, more while the whole suite runs.
  it(
    'the dialog adds and removes menu rows up to 50',
    { timeout: 15_000 },
    async () => {
      renderComponent(DialogFoodRun, { props: { modelValue: true } })
      const rows = () => screen.getAllByTestId('food-run-menu-row')
      const add = () => screen.getByTestId('food-run-menu-add')

      // A run starts without a dish, the participants may add theirs.
      expect(screen.queryAllByTestId('food-run-menu-row')).toHaveLength(0)

      await userEvent.click(add())
      await userEvent.click(add())
      expect(rows()).toHaveLength(2)
      await userEvent.type(
        screen.getAllByLabelText(`${labels}.itemName`)[1],
        'Salami',
      )
      await userEvent.click(screen.getAllByTestId('food-run-menu-remove')[0])
      expect(rows()).toHaveLength(1)
      expect(screen.getByLabelText(`${labels}.itemName`)).toHaveValue('Salami')

      for (let count = 1; count < FOOD_RUN_MENU_MAX_ITEMS; count++) {
        await fireEvent.click(add())
      }
      expect(rows()).toHaveLength(FOOD_RUN_MENU_MAX_ITEMS)
      expect(add()).toBeDisabled()
    },
  )

  it('saves a create without a dish', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true },
    })

    await userEvent.type(screen.getByLabelText(`${labels}.title`), 'Pizza')
    await fireEvent.update(
      screen.getByLabelText(`${labels}.deadline`),
      '2026-11-25T20:00',
    )
    await submit()

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create.mock.calls[0][0].menu).toEqual([])
    expect(view.emitted('save')).toEqual([[9]])
  })

  it('the dialog requires a future deadline on create', async () => {
    renderComponent(DialogFoodRun, { props: { modelValue: true } })

    await fillCreateForm('2026-11-23T10:00')
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemPrice`)[0],
      '9,50',
    )
    await submit()

    expect(await screen.findByText(`${labels}.deadlineFuture`)).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  // The field takes the wall clock of the party's zone, Europe/Berlin (UTC+1 in November), whatever zone the machine
  // running the spec is set to (try `TZ=America/New_York`).
  it('the dialog reads the deadline in the party zone', async () => {
    renderComponent(DialogFoodRun, { props: { modelValue: true } })

    // 12:00Z is 13:00 in Berlin, so a new run starts with the next full hour there.
    expect(screen.getByLabelText(`${labels}.deadline`)).toHaveValue(
      '2026-11-24T14:00',
    )
    // 12:30 in Berlin passed at 11:30Z, though it is still ahead in New York.
    await fillCreateForm('2026-11-24T12:30')
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemPrice`)[0],
      '9,50',
    )
    await submit()

    expect(await screen.findByText(`${labels}.deadlineFuture`)).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  it('the dialog shows the deadline of a run in the party zone', () => {
    renderComponent(DialogFoodRun, { props: { modelValue: true, data: run } })

    expect(screen.getByLabelText(`${labels}.deadline`)).toHaveValue(
      '2026-11-24T12:00',
    )
  })

  it('edits a run with its menu ids and keeps a deadline that passed', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })

    // The field shows the euros with a dot, which it takes as well as a comma.
    expect(screen.getAllByLabelText(`${labels}.itemPrice`)[0]).toHaveValue(
      '9.50',
    )
    await userEvent.click(screen.getByTestId('food-run-menu-add'))
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemName`)[2],
      'Funghi',
    )
    await userEvent.type(
      screen.getAllByLabelText(`${labels}.itemPrice`)[2],
      '10',
    )
    await submit('form.edit')

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    // The unchanged dishes stay out of the body, so a participant's change to one of them meanwhile survives the save.
    expect(edit).toHaveBeenCalledWith(5, {
      title: 'Pizza',
      description: 'Luigi',
      deadline: '2026-11-24T11:00:00.000Z',
      addedMenuItems: [{ name: 'Funghi', price: 1000 }],
      changedMenuItems: [],
      removedMenuItemIds: [],
    })
    expect(view.emitted('edit')).toHaveLength(1)
  })

  it('sends only the changed fields, the new dishes and the ids of the removed ones', async () => {
    renderComponent(DialogFoodRun, {
      props: {
        modelValue: true,
        data: {
          ...run,
          menu: [
            ...run.menu,
            { id: 13, name: 'Funghi', price: 1000, addedByUserId: 3 },
          ],
        },
      },
    })
    const names = () => screen.getAllByLabelText(`${labels}.itemName`)
    const prices = () => screen.getAllByLabelText(`${labels}.itemPrice`)

    // A comma for the dot and spaces around the name change nothing the server stores.
    await userEvent.clear(prices()[0])
    await userEvent.type(prices()[0], '9,50')
    await userEvent.type(names()[0], ' ')
    await userEvent.type(names()[1], ' Piccante')
    await userEvent.click(screen.getAllByTestId('food-run-menu-remove')[2])
    await userEvent.click(screen.getByTestId('food-run-menu-add'))
    await userEvent.type(names()[2], 'Calzone')
    await userEvent.type(prices()[2], '11')
    await submit('form.edit')

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    // The price of the Salami stays out, so a participant's new price for it meanwhile survives the save.
    expect(edit.mock.calls[0][1]).toMatchObject({
      addedMenuItems: [{ name: 'Calzone', price: 1100 }],
      changedMenuItems: [{ id: 12, name: 'Salami Piccante' }],
      removedMenuItemIds: [13],
    })
  })

  it('sends only the price of a dish the host repriced', async () => {
    renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })
    const price = screen.getAllByLabelText(`${labels}.itemPrice`)[0]

    await userEvent.clear(price)
    await userEvent.type(price, '10')
    await submit('form.edit')

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    expect(edit.mock.calls[0][1]).toMatchObject({
      addedMenuItems: [],
      changedMenuItems: [{ id: 11, price: 1000 }],
    })
  })

  it('counts the dishes participants added while the dialog is open against the limit', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })
    const add = () => screen.getByTestId('food-run-menu-add')
    expect(add()).not.toBeDisabled()

    // A live update brings a menu the participants filled up to the limit.
    const added = Array.from(
      { length: FOOD_RUN_MENU_MAX_ITEMS - run.menu.length },
      (_, index) => ({
        id: 100 + index,
        name: `Dish ${String(index)}`,
        price: 500,
        addedByUserId: 3,
      }),
    )
    const menu = [...run.menu, ...added]
    await view.rerender({ modelValue: true, data: { ...run, menu } })
    expect(add()).toBeDisabled()

    // Removing one of the rows the dialog shows frees a place, as the save deletes that dish.
    await userEvent.click(screen.getAllByTestId('food-run-menu-remove')[0])
    expect(add()).not.toBeDisabled()
  })

  it('sends no dish when the host only moves the deadline', async () => {
    renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })

    await fireEvent.update(
      screen.getByLabelText(`${labels}.deadline`),
      '2026-11-25T20:00',
    )
    await submit('form.edit')

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    expect(edit.mock.calls[0][1]).toMatchObject({
      deadline: '2026-11-25T19:00:00.000Z',
      addedMenuItems: [],
      changedMenuItems: [],
      removedMenuItemIds: [],
    })
  })

  it('forgets a removed dish when the dialog opens again', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })
    await userEvent.click(screen.getAllByTestId('food-run-menu-remove')[0])

    await view.rerender({ modelValue: false, data: run })
    await view.rerender({ modelValue: true, data: run })
    await submit('form.edit')

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    expect(edit.mock.calls[0][1]).toMatchObject({
      addedMenuItems: [],
      changedMenuItems: [],
      removedMenuItemIds: [],
    })
  })

  it('drops discarded edits when the dialog opens again in edit mode', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })
    await userEvent.type(screen.getByLabelText(`${labels}.title`), ' Calzone')
    await userEvent.click(screen.getByTestId('food-run-menu-add'))

    await view.rerender({ modelValue: false, data: run })
    await view.rerender({ modelValue: true, data: run })

    expect(screen.getByLabelText(`${labels}.title`)).toHaveValue('Pizza')
    expect(screen.getAllByTestId('food-run-menu-row')).toHaveLength(2)
  })

  it('keeps the typing when the run reloads while the dialog is open', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true, data: run },
    })
    await userEvent.type(screen.getByLabelText(`${labels}.title`), ' Calzone')

    // A live update hands the page a new object of the same run.
    await view.rerender({ modelValue: true, data: { ...run, total: 950 } })

    expect(screen.getByLabelText(`${labels}.title`)).toHaveValue(
      'Pizza Calzone',
    )
  })

  it('offers no restaurant picker without a saved restaurant or on an edit', async () => {
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true },
    })
    await waitFor(() => {
      expect(list).toHaveBeenCalled()
    })
    expect(screen.queryByTestId('food-run-dialog-restaurant')).toBeNull()
    view.unmount()

    list.mockClear().mockResolvedValue([luigi])
    renderComponent(DialogFoodRun, { props: { modelValue: true, data: run } })
    await flushPromises()
    expect(list).not.toHaveBeenCalled()
    expect(screen.queryByTestId('food-run-dialog-restaurant')).toBeNull()
  })

  it('fills the dishes of a picked restaurant and sends its id', async () => {
    list.mockResolvedValue([luigi])
    renderComponent(DialogFoodRun, { props: { modelValue: true } })
    await screen.findByTestId('food-run-dialog-restaurant')

    await userEvent.click(screen.getByTestId('food-run-menu-add'))
    await pickLuigi()

    expect(screen.getAllByLabelText(`${labels}.itemName`)).toHaveLength(2)
    expect(screen.getAllByLabelText(`${labels}.itemName`)[1]).toHaveValue(
      'Salami',
    )
    expect(screen.getAllByLabelText(`${labels}.itemPrice`)[0]).toHaveValue(
      '9.50',
    )

    await userEvent.type(screen.getByLabelText(`${labels}.title`), 'Pizza')
    await fireEvent.update(
      screen.getByLabelText(`${labels}.deadline`),
      '2026-11-25T20:00',
    )
    await submit()

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create.mock.calls[0][0]).toMatchObject({
      menu: [
        { name: 'Margherita', price: 950 },
        { name: 'Salami', price: 1100 },
      ],
      restaurantId: 2,
    })
  })

  it('drops the link but keeps the dishes when the picker is cleared', async () => {
    list.mockResolvedValue([luigi])
    renderComponent(DialogFoodRun, { props: { modelValue: true } })
    await screen.findByTestId('food-run-dialog-restaurant')
    await pickLuigi()

    // The clear icon of the select has no label of its own in the test locale.
    await userEvent.click(
      screen
        .getByTestId('food-run-dialog-restaurant')
        .querySelector<HTMLElement>('.v-field__clearable i')!,
    )

    expect(screen.getAllByTestId('food-run-menu-row')).toHaveLength(2)
    await userEvent.type(screen.getByLabelText(`${labels}.title`), 'Pizza')
    await fireEvent.update(
      screen.getByLabelText(`${labels}.deadline`),
      '2026-11-25T20:00',
    )
    await submit()

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create.mock.calls[0][0]).not.toHaveProperty('restaurantId')
  })

  it('reloads the restaurants and keeps the dishes when the restaurant is gone', async () => {
    list.mockResolvedValueOnce([luigi]).mockResolvedValue([])
    create.mockImplementation((_body, onError) => {
      onError?.('restaurantUnknown')
      return Promise.resolve(null)
    })
    const view = renderComponent(DialogFoodRun, {
      props: { modelValue: true },
    })
    await screen.findByTestId('food-run-dialog-restaurant')
    await pickLuigi()
    await userEvent.type(screen.getByLabelText(`${labels}.title`), 'Pizza')
    await fireEvent.update(
      screen.getByLabelText(`${labels}.deadline`),
      '2026-11-25T20:00',
    )
    await submit()

    await waitFor(() => {
      expect(screen.queryByTestId('food-run-dialog-restaurant')).toBeNull()
    })
    expect(list).toHaveBeenCalledTimes(2)
    expect(screen.getAllByTestId('food-run-menu-row')).toHaveLength(2)
    expect(view.emitted('save')).toBeUndefined()
  })
})
