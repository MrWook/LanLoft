// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ListFoodRunsEntry } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import FoodRunsPage from './index.vue'

vi.mock('~/composables/utils/useApiCall')

const run = (
  id: number,
  overrides: Partial<ListFoodRunsEntry> = {},
): ListFoodRunsEntry => ({
  id,
  title: `Run ${id}`,
  status: FoodRunStatus.OPEN,
  deadline: '2026-11-24T19:00:00.000Z',
  hostDisplayName: 'Gordon',
  participantCount: 2,
  total: 2200,
  ownShare: 950,
  isHost: false,
  ownPayment: {
    payment: FoodRunPayment.CASH,
    chargedAmount: 0,
    paidAt: null,
  },
  ...overrides,
})

const mockList = (runs: ListFoodRunsEntry[]) => {
  vi.mocked(useApiCall).mockResolvedValue(runs)
}

describe('food runs page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    grantPermissions('foodRunsList')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('lists runs with deadline, host and own share', async () => {
    mockList([
      run(1),
      run(2, {
        status: FoodRunStatus.DELIVERED,
        hostDisplayName: null,
        ownShare: 0,
      }),
    ])
    await renderAsyncComponent(FoodRunsPage)

    const [first, second] = screen.getAllByTestId('food-run-card')
    expect(within(first).getByText('Run 1')).toBeTruthy()
    expect(
      within(first).getByTestId('food-run-deadline').textContent,
    ).toContain('dateDayTime 2026-11-24T19:00:00.000Z')
    expect(within(first).getByTestId('food-run-host').textContent).toContain(
      'Gordon',
    )
    expect(
      within(first).getByTestId('food-run-own-share').textContent,
    ).toContain('currency 9.5')
    expect(within(first).getByTestId('food-run-total').textContent).toContain(
      'currency 22',
    )
    expect(within(first).getByTestId('food-run-status').textContent).toContain(
      'pages.foodRuns.statuses.open',
    )

    // a deleted host and no own lines
    expect(within(second).getByTestId('food-run-host').textContent).toContain(
      'pages.foodRuns.deletedHost',
    )
    expect(within(second).queryByTestId('food-run-own-share')).toBeNull()
  })

  it('tells whether the own share is settled', async () => {
    mockList([
      run(1),
      run(2, {
        ownPayment: {
          payment: FoodRunPayment.BALANCE,
          chargedAmount: 950,
          paidAt: null,
        },
        status: FoodRunStatus.ORDERED,
      }),
      run(3, { isHost: true }),
      run(4, {
        status: FoodRunStatus.CANCELED,
        ownPayment: {
          payment: FoodRunPayment.CASH,
          chargedAmount: 0,
          paidAt: null,
        },
      }),
      run(5, { ownShare: 0, ownPayment: null }),
    ])
    await renderAsyncComponent(FoodRunsPage)

    const states = screen
      .getAllByTestId('food-run-card')
      .map(
        (card) =>
          within(card)
            .queryByTestId('food-run-own-payment')
            ?.textContent.trim() ?? null,
      )
    expect(states).toEqual([
      '(pages.foodRuns.ownPayment.cashOpen)',
      '(pages.foodRuns.ownPayment.charged)',
      '(pages.foodRuns.ownPayment.host)',
      // finished runs are listed after the running ones; a canceled run with nothing paid owes nothing
      null,
      null,
    ])
  })

  it('keeps the running runs apart from the finished ones', async () => {
    mockList([
      run(1, { status: FoodRunStatus.DELIVERED }),
      run(2, { status: FoodRunStatus.ORDERED }),
      run(3, { status: FoodRunStatus.CANCELED }),
      run(4),
    ])
    await renderAsyncComponent(FoodRunsPage)

    const titles = (section: string) =>
      within(screen.getByTestId(`food-runs-section-${section}`))
        .getAllByTestId('food-run-card')
        .map((card) =>
          within(card)
            .getByText(/^Run \d$/)
            .textContent.trim(),
        )
    expect(titles('running')).toEqual(['Run 2', 'Run 4'])
    expect(titles('finished')).toEqual(['Run 1', 'Run 3'])
  })

  it('leaves out a section without runs', async () => {
    mockList([run(1)])
    await renderAsyncComponent(FoodRunsPage)

    expect(screen.getByTestId('food-runs-section-running')).toBeTruthy()
    expect(screen.queryByTestId('food-runs-section-finished')).toBeNull()
  })

  it('counts down to the deadline while a run takes orders', async () => {
    vi.useFakeTimers({
      now: new Date('2026-11-24T17:55:00.000Z'),
      toFake: ['Date', 'setInterval', 'clearInterval'],
    })
    mockList([run(1), run(2, { status: FoodRunStatus.ORDERED })])
    await renderAsyncComponent(FoodRunsPage, {
      global: {
        mocks: {
          $t: (key: string, argument?: unknown) =>
            argument === undefined ? key : `${key} ${JSON.stringify(argument)}`,
        },
      },
    })

    const [open, ordered] = screen.getAllByTestId('food-run-card')
    expect(within(open).getByTestId('food-run-countdown')).toHaveTextContent(
      'pages.foodRuns.closesIn {"time":"timeLeft.hoursMinutes {\\"hours\\":1,\\"minutes\\":5}"}',
    )
    expect(within(ordered).queryByTestId('food-run-countdown')).toBeNull()
  })

  // An hour count past a day read as a clock time ("26:30 h"), and the deadline's date stands next to it.
  it('counts down nothing while the deadline is a day or more away', async () => {
    vi.useFakeTimers({
      now: new Date('2026-11-21T17:55:00.000Z'),
      toFake: ['Date', 'setInterval', 'clearInterval'],
    })
    mockList([run(1)])
    await renderAsyncComponent(FoodRunsPage)

    expect(screen.getByTestId('food-run-deadline')).toBeInTheDocument()
    expect(screen.queryByTestId('food-run-countdown')).toBeNull()
  })

  it('links every card to the page of its run', async () => {
    mockList([run(1), run(2)])
    await renderAsyncComponent(FoodRunsPage)

    expect(
      screen
        .getAllByTestId('food-run-link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/general/food-runs/1', '/general/food-runs/2'])
  })

  it('tells when nobody started a run yet', async () => {
    mockList([])
    await renderAsyncComponent(FoodRunsPage)

    expect(screen.getByTestId('food-runs-empty')).toBeTruthy()
    expect(screen.queryByTestId('food-run-card')).toBeNull()
  })

  it('says that the first load failed and loads again on retry', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    await renderAsyncComponent(FoodRunsPage)

    expect(screen.getByTestId('load-failed')).toBeTruthy()
    expect(screen.queryByTestId('food-runs-empty')).toBeNull()

    mockList([run(1)])
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByText('Run 1')).toBeTruthy()
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('shows the start button only with foodRunsHost', async () => {
    mockList([])
    const view = await renderAsyncComponent(FoodRunsPage)
    expect(screen.queryByTestId('dialog-open-add')).toBeNull()
    view.unmount()

    grantPermissions('foodRunsList', 'foodRunsHost')
    await renderAsyncComponent(FoodRunsPage)
    expect(screen.getByTestId('dialog-open-add')).toBeTruthy()
  })

  it('reloads on the food runs topic', async () => {
    setLiveUpdatesConnected(true)
    mockList([run(1)])
    await renderAsyncComponent(FoodRunsPage)
    vi.mocked(useApiCall).mockClear()
    mockList([run(1), run(2)])

    publishLiveUpdate(LiveUpdateTopic.FOOD_RUNS)

    expect(await screen.findByText('Run 2')).toBeTruthy()
    expect(useApiCall).toHaveBeenCalledWith('/general/food-runs', {})
  })
})
