// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import NowNextPage from './now-next.vue'

vi.mock('~/composables/utils/useApiCall')

const now = new Date('2019-11-22T13:00:00.000Z')

// The public announcement list carries the server's time, the timetable doesn't
const serveWithServerTime =
  (serverTime: string | null, entries: TimetableActivity[]) =>
  async (path: string) => {
    if (path !== '/general/announcements') {
      return entries
    }
    return serverTime && { serverTime, announcements: [], quiet: false }
  }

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
    vi.mocked(useApiCall).mockImplementation(
      serveWithServerTime(now.toISOString(), [cs2, quake]),
    )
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

  it('asks only for the public announcements for the time', async () => {
    await renderAsyncComponent(NowNextPage)

    expect(useApiCall).toHaveBeenCalledWith('/general/announcements', {
      query: { publicOnly: true },
    })
  })

  it("counts with the server's time, not the clock of the device", async () => {
    // the stream PC is five hours behind
    vi.mocked(useApiCall).mockImplementation(
      serveWithServerTime('2019-11-22T18:00:00.000Z', [cs2, quake]),
    )

    await renderAsyncComponent(NowNextPage)

    expect(screen.getByTestId('screen-now')).toHaveTextContent('Quake Duel')
    expect(screen.queryByTestId('screen-next')).not.toBeInTheDocument()
  })

  it("counts with the device's clock while the server's time could not be loaded", async () => {
    vi.mocked(useApiCall).mockImplementation(
      serveWithServerTime(null, [cs2, quake]),
    )

    await renderAsyncComponent(NowNextPage)

    expect(screen.getByTestId('screen-now')).toHaveTextContent('CS2 Tournament')
    expect(screen.getByTestId('screen-next')).toHaveTextContent('Quake Duel')
  })
})
