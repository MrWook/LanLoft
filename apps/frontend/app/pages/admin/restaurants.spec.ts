// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import Restaurants from './restaurants.vue'

vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: vi.fn(),
}))

// Shows what it was opened on, and lets a test emit the edit.
const DialogRestaurant = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: {
      type: Object as () => { name: string; updatedAt: string } | null,
      default: null,
    },
  },
  emits: ['edit', 'changed'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-restaurant' }, [
            h('span', props.data?.name),
            h('span', props.data?.updatedAt),
            h(
              'button',
              {
                onClick: () => {
                  emit('edit')
                },
              },
              'dialog edit',
            ),
            h(
              'button',
              {
                onClick: () => {
                  emit('changed')
                },
              },
              'dialog changed',
            ),
          ])
        : null,
})

const restaurants: Restaurant[] = [
  {
    id: 1,
    name: 'Luigi',
    phone: '0123',
    updatedAt: '2019-11-22T13:00:00.000Z',
    menu: [
      { id: 1, name: 'Margherita', price: 950 },
      { id: 2, name: 'Salami', price: 1100 },
    ],
  },
  {
    id: 2,
    name: 'Mario',
    phone: null,
    updatedAt: '2019-11-21T12:00:00.000Z',
    menu: [],
  },
]

const mockRestaurants = () => {
  const $restaurants = {
    listOrNull: vi.fn().mockResolvedValue(restaurants),
    edit: vi.fn(),
    remove: vi.fn().mockResolvedValue(true),
    isAllowedToManage: computed(() => true),
  }
  vi.mocked(useRestaurants).mockReturnValue(
    $restaurants as unknown as ReturnType<typeof useRestaurants>,
  )
  return $restaurants
}

const renderPage = () =>
  renderAsyncComponent(Restaurants, {
    global: { stubs: { DialogRestaurant } },
  })

const getRow = (name: string) =>
  screen.getByRole('cell', { name }).closest('tr')!

describe('restaurants admin page', () => {
  beforeEach(() => {
    vi.mocked(useRestaurants).mockReset()
  })

  it('should list the restaurants with phone, dish count and last saved', async () => {
    mockRestaurants()

    await renderPage()

    const rows = screen.getAllByRole<HTMLTableRowElement>('row').slice(1)
    expect(
      rows.map((row) =>
        Array.from(row.cells)
          .slice(0, 4)
          .map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      ['Luigi', '0123', '2', 'dateDayTime 2019-11-22T13:00:00.000Z'],
      ['Mario', '', '0', 'dateDayTime 2019-11-21T12:00:00.000Z'],
    ])
  })

  it('should open the dialog on the restaurant and reload after the edit', async () => {
    const $restaurants = mockRestaurants()
    await renderPage()

    await userEvent.click(within(getRow('Mario')).getByTestId('button-edit'))
    expect(
      within(screen.getByTestId('dialog-restaurant')).getByText('Mario'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

    expect($restaurants.listOrNull).toHaveBeenCalledTimes(2)
  })

  it('should delete a restaurant after the confirmation and reload', async () => {
    const $restaurants = mockRestaurants()
    await renderPage()

    await userEvent.click(within(getRow('Luigi')).getByTestId('button-delete'))
    expect(
      await screen.findByText('pages.restaurants.admin.removeText'),
    ).toBeInTheDocument()
    expect($restaurants.remove).not.toHaveBeenCalled()
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($restaurants.remove).toHaveBeenCalledExactlyOnceWith(1)
    expect($restaurants.listOrNull).toHaveBeenCalledTimes(2)
  })

  it('should reload on food run updates', async () => {
    const $restaurants = mockRestaurants()
    await renderPage()
    $restaurants.listOrNull.mockClear()

    publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)

    expect($restaurants.listOrNull).toHaveBeenCalled()
  })

  it('should say where restaurants come from while there is none', async () => {
    mockRestaurants().listOrNull.mockResolvedValue([])

    await renderPage()

    expect(screen.getByTestId('restaurants-empty-hint')).toHaveTextContent(
      'pages.restaurants.admin.emptyHint',
    )
  })

  it('should not show the hint next to restaurants', async () => {
    mockRestaurants()

    await renderPage()

    expect(
      screen.queryByTestId('restaurants-empty-hint'),
    ).not.toBeInTheDocument()
  })

  it('should offer a retry when the restaurants never loaded', async () => {
    const $restaurants = mockRestaurants()
    $restaurants.listOrNull.mockResolvedValueOnce(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(
      screen.queryByTestId('restaurants-empty-hint'),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByRole('cell', { name: 'Luigi' })).toBeVisible()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  // a hiccup on a live update would otherwise empty the table
  it('should keep the restaurants when a reload fails', async () => {
    const $restaurants = mockRestaurants()
    await renderPage()
    $restaurants.listOrNull.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)

    await waitFor(() => {
      expect($restaurants.listOrNull).toHaveBeenCalledTimes(2)
    })
    expect(screen.getByRole('cell', { name: 'Luigi' })).toBeVisible()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should hand the open dialog the restaurant as reloaded when it changed meanwhile', async () => {
    const $restaurants = mockRestaurants()
    await renderPage()
    await userEvent.click(within(getRow('Mario')).getByTestId('button-edit'))
    const updatedAt = '2019-11-23T08:00:00.000Z'
    $restaurants.listOrNull.mockResolvedValue([
      restaurants[0],
      { ...restaurants[1], updatedAt },
    ])

    await userEvent.click(
      screen.getByRole('button', { name: 'dialog changed' }),
    )

    expect($restaurants.listOrNull).toHaveBeenCalledTimes(2)
    expect(
      within(screen.getByTestId('dialog-restaurant')).getByText(updatedAt),
    ).toBeInTheDocument()
  })
})
