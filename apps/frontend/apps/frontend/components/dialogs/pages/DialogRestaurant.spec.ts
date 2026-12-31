// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogRestaurant from './DialogRestaurant.vue'

const { edit } = vi.hoisted(() => ({ edit: vi.fn() }))
vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: () => ({ edit }),
}))

const luigi: Restaurant = {
  id: 1,
  name: 'Luigi',
  phone: '0123',
  updatedAt: '2026-11-24T19:00:00.000Z',
  menu: [
    { id: 1, name: 'Margherita', price: 950 },
    { id: 2, name: 'Salami', price: 1100 },
  ],
}

const labels = 'pages.restaurants'

const renderDialog = () =>
  renderComponent(DialogRestaurant, {
    props: { modelValue: true, data: luigi },
  })

describe('DialogRestaurant', () => {
  beforeEach(() => {
    edit.mockReset().mockResolvedValue(true)
  })

  it('shows the restaurant and sends the whole menu with the changes', async () => {
    const view = renderDialog()
    expect(screen.getByLabelText(`${labels}.name`)).toHaveValue('Luigi')

    const name = screen.getByLabelText(`${labels}.name`)
    await userEvent.clear(name)
    await userEvent.type(name, ' Mario ')
    await userEvent.clear(screen.getByLabelText(`${labels}.phone`))
    const prices = screen.getAllByLabelText('pages.foodRuns.dialog.itemPrice')
    await userEvent.clear(prices[1])
    await userEvent.type(prices[1], '12,50')
    await userEvent.click(screen.getAllByTestId('restaurant-menu-remove')[0])
    await userEvent.click(screen.getByTestId('restaurant-menu-add'))
    const names = screen.getAllByLabelText('pages.foodRuns.dialog.itemName')
    await userEvent.type(names[1], 'Tonno')
    await userEvent.type(
      screen.getAllByLabelText('pages.foodRuns.dialog.itemPrice')[1],
      '9',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    expect(edit).toHaveBeenCalledWith(
      1,
      {
        name: 'Mario',
        phone: null,
        menu: [
          { name: 'Salami', price: 1250 },
          { name: 'Tonno', price: 900 },
        ],
        loadedUpdatedAt: luigi.updatedAt,
      },
      expect.any(Function),
    )
    expect(view.emitted('edit')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('stays open when the save fails', async () => {
    edit.mockResolvedValue(false)
    const view = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(1)
    })
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('closes and asks for a reload when the restaurant changed meanwhile', async () => {
    edit.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        expect(onError('restaurantChanged')).toBe(false)
        return false
      },
    )
    const view = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(view.emitted('edit')).toHaveLength(1)
    })
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('does not send a name of only spaces', async () => {
    renderDialog()
    const name = screen.getByLabelText(`${labels}.name`)
    await userEvent.clear(name)
    await userEvent.type(name, '   ')

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(edit).not.toHaveBeenCalled()
  })
})
