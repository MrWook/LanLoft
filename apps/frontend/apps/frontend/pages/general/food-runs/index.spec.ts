// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { ListFoodRunsEntry } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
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
