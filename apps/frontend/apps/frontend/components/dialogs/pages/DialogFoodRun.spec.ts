// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogFoodRun from './DialogFoodRun.vue'

const { create, edit } = vi.hoisted(() => ({
  create: vi.fn(),
  edit: vi.fn(),
}))
vi.mock('~/composables/pages/general/useFoodRuns', () => ({
  default: () => ({ create, edit }),
}))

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
    expect(create).toHaveBeenCalledWith({
      title: 'Pizza',
      description: '',
      deadline: new Date('2026-11-25T20:00').toISOString(),
      menu: [{ name: 'Margherita', price: 950 }],
    })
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
    expect(edit).toHaveBeenCalledWith(5, {
      title: 'Pizza',
      description: 'Luigi',
      deadline: '2026-11-24T11:00:00.000Z',
      menu: [
        { id: 11, name: 'Margherita', price: 950 },
        { id: 12, name: 'Salami', price: 1100 },
        { name: 'Funghi', price: 1000 },
      ],
    })
    expect(view.emitted('edit')).toHaveLength(1)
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
})
