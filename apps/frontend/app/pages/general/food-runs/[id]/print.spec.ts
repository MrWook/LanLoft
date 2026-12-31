// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import PrintPage from './print.vue'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('~/composables/pages/general/useFoodRuns', () => ({
  default: () => ({ get }),
}))

const run: GetFoodRunResponse = {
  id: 5,
  title: 'Pizza',
  description: '',
  deadline: '2026-11-24T19:00:00.000Z',
  status: FoodRunStatus.ORDERED,
  host: { id: 1, displayName: 'Gordon' },
  orderedAt: '2026-11-24T19:05:00.000Z',
  deliveredAt: null,
  canManage: true,
  menu: [{ id: 11, name: 'Margherita', price: 950, addedByUserId: null }],
  people: [
    {
      userId: 4,
      displayName: 'Bob',
      payment: FoodRunPayment.CASH,
      share: 950,
      chargedAmount: 0,
      paidAt: null,
      lines: [
        {
          id: 1,
          menuItemId: 11,
          name: 'Margherita',
          price: 950,
          quantity: 1,
          note: '',
        },
      ],
    },
  ],
  itemTotals: [{ menuItemId: 11, name: 'Margherita', quantity: 1, notes: [] }],
  total: 950,
  restaurant: null,
}

// The back button is a router link, which has no href without a router.
const renderWithRouter = () =>
  renderComponent(PrintPage, {
    global: {
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
    },
  })

describe('food run print page', () => {
  // The spy itself is asserted on, since window.print would be an unbound method in expect.
  let print: Mock<() => void>

  beforeEach(() => {
    useRoute().params.id = '5'
    get.mockReset().mockResolvedValue(run)
    print = vi.fn<() => void>()
    vi.spyOn(window, 'print').mockImplementation(print)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('the print page renders without the layout', async () => {
    renderComponent(PrintPage)
    await flushPromises()

    expect(vi.mocked(definePageMeta).mock.calls).toContainEqual([
      { layout: false },
    ])
    expect(get).toHaveBeenCalledWith(5, expect.any(Function))
    expect(screen.getByTestId('food-run-print-title')).toHaveTextContent(
      'Pizza',
    )
    expect(screen.getByTestId('food-run-host')).toHaveTextContent('Gordon')
    expect(screen.getAllByTestId('food-run-person')).toHaveLength(1)
    // The courier gets no buttons to mark anyone paid.
    expect(screen.queryByTestId('food-run-mark-paid')).toBeNull()
    // The browser's print dialog opens on the button, not on load.
    expect(print).not.toHaveBeenCalled()

    await userEvent.click(screen.getByTestId('food-run-print-button'))
    expect(print).toHaveBeenCalledTimes(1)
  })

  it('says so when the run does not exist', async () => {
    get.mockImplementation(
      async (_id: number, onError: (code: unknown) => boolean) => {
        expect(onError('notFound')).toBe(true)
        return null
      },
    )
    renderComponent(PrintPage)
    await flushPromises()

    expect(screen.getByTestId('food-run-not-found')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('says that the load failed and loads again on retry', async () => {
    get.mockImplementation(
      async (_id: number, onError: (code: unknown) => boolean) => {
        expect(onError('internalServerError')).toBe(false)
        return null
      },
    )
    renderComponent(PrintPage)
    await flushPromises()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('food-run-not-found')).toBeNull()

    get.mockReset().mockResolvedValue(run)
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByTestId('food-run-print-title')).toHaveTextContent(
      'Pizza',
    )
  })

  it('leads back to the run, as the sheet has no layout', async () => {
    renderWithRouter()
    await flushPromises()

    const back = screen.getByTestId('food-run-print-back')
    expect(back).toHaveAttribute('href', '/general/food-runs/5')
    expect(back).toHaveTextContent('pages.foodRuns.print.back')
  })

  it('leads back to the list when the run does not exist', async () => {
    get.mockImplementation(
      async (_id: number, onError: (code: unknown) => boolean) => {
        onError('notFound')
        return null
      },
    )
    renderWithRouter()
    await flushPromises()

    const back = screen.getByTestId('food-run-print-back')
    expect(back).toHaveAttribute('href', '/general/food-runs')
    expect(back).toHaveTextContent('pages.foodRuns.detail.back')
  })
})
