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

  // closing would lose the typed menu, the reloaded restaurant only brings a new update time
  it('stays open with the typed input and asks for a reload when the restaurant changed meanwhile', async () => {
    edit.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        // the alert says why, so the toast is left out; any other refusal still toasts
        expect(onError('internalServerError')).toBe(false)
        expect(onError('restaurantChanged')).toBe(true)
        return false
      },
    )
    const view = renderDialog()
    const name = screen.getByLabelText(`${labels}.name`)
    await userEvent.clear(name)
    await userEvent.type(name, 'Mario')

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(view.emitted('changed')).toHaveLength(1)
    })
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText(`${labels}.name`)).toHaveValue('Mario')
    expect(screen.getByTestId('restaurant-changed')).toHaveTextContent(
      `${labels}.admin.changedMeanwhile`,
    )
  })

  it('sends the update time of the restaurant the page reloaded', async () => {
    edit.mockImplementationOnce(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        onError('restaurantChanged')
        return false
      },
    )
    const view = renderDialog()
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))
    await waitFor(() => {
      expect(view.emitted('changed')).toHaveLength(1)
    })

    const updatedAt = '2026-11-24T20:00:00.000Z'
    await view.rerender({ modelValue: true, data: { ...luigi, updatedAt } })
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(edit).toHaveBeenCalledTimes(2)
    })
    expect(edit).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ loadedUpdatedAt: updatedAt }),
      expect.any(Function),
    )
    expect(view.emitted('edit')).toHaveLength(1)
  })

  // the backend refuses a restaurant without a dish
  it('says a menu needs a dish and does not send an empty one', async () => {
    renderDialog()
    expect(
      screen.queryByTestId('restaurant-menu-empty'),
    ).not.toBeInTheDocument()

    // the rows move up as they go, so the first one is removed until none is left
    while (screen.queryAllByTestId('restaurant-menu-remove').length) {
      await userEvent.click(screen.getAllByTestId('restaurant-menu-remove')[0])
    }
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(screen.getByTestId('restaurant-menu-empty')).toHaveTextContent(
      `${labels}.admin.menuRequired`,
    )
    expect(edit).not.toHaveBeenCalled()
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
