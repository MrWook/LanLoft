// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogRestaurantSaveBack from './DialogRestaurantSaveBack.vue'

const { list, saveBack } = vi.hoisted(() => ({
  list: vi.fn(),
  saveBack: vi.fn(),
}))
vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: () => ({ list, saveBack }),
}))

const restaurant: Restaurant = {
  id: 2,
  name: 'Luigi',
  phone: null,
  updatedAt: '2026-11-24T19:00:00.000Z',
  menu: [
    { id: 1, name: 'Margherita', price: 800 },
    { id: 2, name: 'Salami', price: 900 },
  ],
}

const props = {
  modelValue: true,
  runId: 5,
  restaurantId: 2,
  runMenu: [
    { name: 'margherita', price: 850 },
    { name: 'Tonno', price: 700 },
  ],
}

describe('DialogRestaurantSaveBack', () => {
  beforeEach(() => {
    list.mockReset().mockResolvedValue([restaurant])
    saveBack.mockReset().mockResolvedValue(true)
  })

  it('lists the added, changed and removed dishes and saves back', async () => {
    const view = renderComponent(DialogRestaurantSaveBack, { props })

    expect(
      await screen.findByTestId('restaurant-save-back-added'),
    ).toHaveTextContent('Tonno')
    expect(
      screen.getByTestId('restaurant-save-back-changed'),
    ).toHaveTextContent('Margherita')
    expect(
      screen.getByTestId('restaurant-save-back-removed'),
    ).toHaveTextContent('Salami')

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.restaurants.saveBackDialog.confirm',
      }),
    )

    await waitFor(() => {
      expect(saveBack).toHaveBeenCalledWith(5, restaurant.updatedAt)
    })
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('lists a dish that is added twice once per entry', async () => {
    renderComponent(DialogRestaurantSaveBack, {
      props: {
        ...props,
        runMenu: [
          ...restaurant.menu,
          { name: 'Pizza', price: 700 },
          { name: 'Pizza', price: 700 },
        ],
      },
    })

    const added = await screen.findByTestId('restaurant-save-back-added')
    expect(within(added).getAllByText('Pizza')).toHaveLength(2)
  })

  it('says the restaurant is up to date and offers no save', async () => {
    renderComponent(DialogRestaurantSaveBack, {
      props: { ...props, runMenu: [...restaurant.menu].reverse() },
    })

    expect(
      await screen.findByTestId('restaurant-save-back-up-to-date'),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'pages.restaurants.saveBackDialog.confirm',
      }),
    ).toBeNull()
  })

  it('offers no save when the restaurant is not in the list', async () => {
    list.mockResolvedValue([])
    renderComponent(DialogRestaurantSaveBack, { props })

    expect(
      await screen.findByTestId('restaurant-save-back-unavailable'),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'pages.restaurants.saveBackDialog.confirm',
      }),
    ).toBeNull()
  })

  it('stays open and reloads the restaurant when the save is refused', async () => {
    saveBack.mockResolvedValue(false)
    const view = renderComponent(DialogRestaurantSaveBack, { props })

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.restaurants.saveBackDialog.confirm',
      }),
    )

    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2)
    })
    expect(saveBack).toHaveBeenCalledTimes(1)
    expect(view.emitted('save')).toBeUndefined()
  })
})
