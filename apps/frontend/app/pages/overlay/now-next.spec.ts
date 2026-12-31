// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import NowNextPage from './now-next.vue'

vi.mock('~/composables/utils/useApiCall')

const now = new Date('2019-11-22T13:00:00.000Z')

const entry = (
  id: number,
  title: string,
  start: string,
  end: string,
): TimetableActivity => ({ kind: 'entry', id, title, details: '', start, end })

const cs2 = entry(
  1,
  'CS2 Tournament',
  '2019-11-22T10:00:00.000Z',
  '2019-11-22T15:00:00.000Z',
)
const quake = entry(
  2,
  'Quake Duel',
  '2019-11-22T17:30:00.000Z',
  '2019-11-22T18:30:00.000Z',
)

describe('overlay now-next page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(now)
    vi.mocked(useApiCall).mockResolvedValue([cs2, quake])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the running and the next entries', async () => {
    await renderAsyncComponent(NowNextPage)

    expect(screen.getByTestId('screen-now')).toHaveTextContent('CS2 Tournament')
    expect(screen.getByTestId('screen-next')).toHaveTextContent('Quake Duel')
  })

  it('moves on at the clock', async () => {
    await renderAsyncComponent(NowNextPage)
    expect(screen.getByTestId('screen-now')).toHaveTextContent('CS2 Tournament')

    await vi.advanceTimersByTimeAsync(5 * 60 * 60_000)

    expect(screen.getByTestId('screen-now')).toHaveTextContent('Quake Duel')
    expect(screen.queryByTestId('screen-next')).not.toBeInTheDocument()
  })
})
