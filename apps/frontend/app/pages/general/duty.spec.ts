// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DutyPage from './duty.vue'

vi.mock('~/composables/utils/useApiCall')

const now = new Date('2019-11-22T14:00:00.000Z')

const shift = (
  id: number,
  start: string,
  end: string,
  overrides: Partial<DutyShiftEntry> = {},
): DutyShiftEntry => ({
  id,
  title: `Shift ${id}`,
  user: { id: 2, displayName: 'Alyx' },
  start,
  end,
  note: null,
  offered: false,
  seriesId: null,
  ...overrides,
})

// What the routes around the roster answer when a spec cares for the shifts only
const answerOthers = (url: string) => {
  switch (url) {
    case '/general/duty/availability/all':
    case '/admin/users':
      return []
    case '/general/duty/availability':
      return { ranges: [], preferences: '' }
    default:
      return undefined
  }
}

const mockList = (shifts: DutyShiftEntry[]) => {
  vi.mocked(useApiCall).mockImplementation(
    async (url) => answerOthers(url) ?? { shifts },
  )
}

// The slide group under VTabs stamps a click with Date.now() in its capture listener, and Vue skips a handler attached
// at or after that stamp. With the date frozen the tab's handler counts as attached too late, so the clock moves first.
const clickTab = async (testId: string) => {
  vi.setSystemTime(Date.now() + 1)
  await fireEvent.click(screen.getByTestId(testId))
}

describe('duty page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    vi.mocked(useApiCall).mockReset()
    grantPermissions('dutyList')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('groups by start day', async () => {
    // 23:30 and 00:30 are one hour apart but on two days of the party zone (Europe/Berlin)
    mockList([
      shift(1, '2019-11-22T09:00:00.000Z', '2019-11-22T11:00:00.000Z'),
      shift(2, '2019-11-22T12:00:00.000Z', '2019-11-22T13:00:00.000Z'),
      shift(3, '2019-11-22T22:30:00.000Z', '2019-11-23T00:30:00.000Z'),
      shift(4, '2019-11-22T23:30:00.000Z', '2019-11-23T01:30:00.000Z'),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const days = screen.getAllByTestId('duty-day')
    expect(days).toHaveLength(2)
    expect(within(days[0]).getAllByTestId('duty-shift')).toHaveLength(3)
    expect(within(days[1]).getAllByTestId('duty-shift')).toHaveLength(1)
    expect(within(days[1]).getByText('Shift 4')).toBeTruthy()
  })

  it('says that the first load failed and loads again on retry', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (url) => answerOthers(url) ?? null,
    )
    await renderAsyncComponent(DutyPage)
    await flushPromises()

    expect(screen.getByTestId('load-failed')).toBeTruthy()
    expect(screen.queryByTestId('duty-empty')).toBeNull()

    mockList([shift(1, '2019-11-22T16:00:00.000Z', '2019-11-22T18:00:00.000Z')])
    await fireEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByText('Shift 1')).toBeTruthy()
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('highlights the running shift', async () => {
    mockList([
      shift(1, '2019-11-22T10:00:00.000Z', '2019-11-22T12:00:00.000Z'),
      shift(2, '2019-11-22T13:00:00.000Z', '2019-11-22T15:00:00.000Z'),
      shift(3, '2019-11-22T16:00:00.000Z', '2019-11-22T18:00:00.000Z'),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const [over, running, later] = screen.getAllByTestId('duty-shift')
    expect(running.classList.contains('duty-shift--running')).toBe(true)
    expect(within(running).queryByTestId('duty-running-chip')).toBeTruthy()
    expect(over.classList.contains('duty-shift--running')).toBe(false)
    expect(later.classList.contains('duty-shift--running')).toBe(false)
  })

  it('marks the ended shifts and keeps the running one apart from an offer', async () => {
    mockList([
      shift(1, '2019-11-22T10:00:00.000Z', '2019-11-22T12:00:00.000Z', {
        offered: true,
      }),
      shift(2, '2019-11-22T13:00:00.000Z', '2019-11-22T15:00:00.000Z', {
        offered: true,
      }),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const [over, running] = screen.getAllByTestId('duty-shift')
    // the server refuses to hand over a running shift, so its offer is no longer up for grabs either
    expect(within(running).queryByTestId('duty-offered-chip')).toBeNull()
    expect(over.classList.contains('duty-shift--ended')).toBe(true)
    expect(within(over).getByTestId('duty-ended-chip')).toBeTruthy()
    // an offer that nobody took before the end is no longer up for grabs
    expect(within(over).queryByTestId('duty-offered-chip')).toBeNull()
    expect(running.classList.contains('duty-shift--ended')).toBe(false)
    expect(within(running).queryByTestId('duty-ended-chip')).toBeNull()
    expect(
      within(running).getByTestId('duty-running-chip').classList,
    ).toContain('text-info')
  })

  it('marks a free upcoming shift up for grabs, a free started or ended one not', async () => {
    mockList([
      shift(1, '2019-11-22T10:00:00.000Z', '2019-11-22T12:00:00.000Z', {
        user: null,
      }),
      // starts right now, so it already runs
      shift(3, now.toISOString(), '2019-11-22T15:00:00.000Z', { user: null }),
      shift(2, '2019-11-22T16:00:00.000Z', '2019-11-22T18:00:00.000Z', {
        user: null,
      }),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const [over, starting, upcoming] = screen.getAllByTestId('duty-shift')
    expect(within(starting).getByTestId('duty-running-chip')).toBeTruthy()
    expect(within(starting).queryByTestId('duty-offered-chip')).toBeNull()
    expect(within(over).getByTestId('duty-unassigned')).toHaveTextContent(
      'pages.duty.open',
    )
    expect(within(over).queryByTestId('duty-offered-chip')).toBeNull()
    expect(within(upcoming).getByTestId('duty-unassigned')).toBeTruthy()
    expect(within(upcoming).getByTestId('duty-offered-chip')).toBeTruthy()
  })

  it('the add button shows only with dutyCreate', async () => {
    mockList([])
    const view = await renderAsyncComponent(DutyPage)
    expect(screen.queryByTestId('dialog-open-add')).toBeNull()
    view.unmount()

    grantPermissions('dutyList', 'dutyCreate')
    await renderAsyncComponent(DutyPage)
    expect(screen.queryByTestId('dialog-open-add')).toBeTruthy()
  })

  describe('own shifts and past days', () => {
    beforeEach(() => {
      useUser().user.value.userId = 2
    })

    const plan = () => [
      shift(1, '2019-11-21T09:00:00.000Z', '2019-11-21T11:00:00.000Z'),
      shift(2, '2019-11-22T16:00:00.000Z', '2019-11-22T18:00:00.000Z'),
      shift(3, '2019-11-22T18:00:00.000Z', '2019-11-22T20:00:00.000Z', {
        user: { id: 5, displayName: 'Barney' },
      }),
    ]

    it('marks the shifts of the viewer', async () => {
      mockList(plan())
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 2')

      const [own, other] = screen.getAllByTestId('duty-shift')
      expect(own.classList.contains('duty-shift--own')).toBe(true)
      expect(within(own).getByTestId('duty-own-chip')).toBeTruthy()
      expect(within(other).queryByTestId('duty-own-chip')).toBeNull()
    })

    it('folds away the days that are over until asked for', async () => {
      mockList(plan())
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 2')

      expect(screen.queryByText('Shift 1')).toBeNull()
      expect(screen.getAllByTestId('duty-day')).toHaveLength(1)

      await fireEvent.click(screen.getByTestId('duty-toggle-past'))

      expect(screen.getByText('Shift 1')).toBeTruthy()
      expect(screen.getAllByTestId('duty-day')).toHaveLength(2)
    })

    it('shows only the own shifts when asked to', async () => {
      mockList(plan())
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 2')

      await fireEvent.click(
        within(screen.getByTestId('duty-only-mine')).getByRole('checkbox'),
      )

      expect(screen.getByText('Shift 2')).toBeTruthy()
      expect(screen.queryByText('Shift 3')).toBeNull()
    })

    it('tells when the viewer has no shift to show', async () => {
      mockList([plan()[2]])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 3')

      await fireEvent.click(
        within(screen.getByTestId('duty-only-mine')).getByRole('checkbox'),
      )

      expect(screen.getByTestId('duty-none-shown')).toBeTruthy()
    })
  })

  describe('availability', () => {
    const upcoming = [
      '2019-11-22T16:00:00.000Z',
      '2019-11-22T18:00:00.000Z',
    ] as const

    it('hides the card without dutyAvailabilityEdit', async () => {
      mockList([shift(1, ...upcoming)])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')

      expect(screen.queryByTestId('duty-availability-card')).toBeNull()
    })

    it('shows the card with dutyAvailabilityEdit and the overview on its own tab', async () => {
      grantPermissions('dutyList', 'dutyAvailabilityEdit')
      mockList([shift(1, ...upcoming)])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')

      expect(screen.getByTestId('duty-availability-card')).toBeTruthy()
      expect(screen.queryByTestId('duty-availability-overview')).toBeNull()

      await clickTab('duty-tab-availability')

      expect(
        await screen.findByTestId('duty-availability-overview'),
      ).toBeTruthy()
      expect(screen.getByTestId('duty-availability-card')).not.toBeVisible()
      expect(screen.queryByText('Shift 1')).toBeNull()
    })

    it('keeps the draft of the card across a look at the overview', async () => {
      grantPermissions('dutyList', 'dutyAvailabilityEdit')
      mockList([shift(1, ...upcoming)])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')

      await fireEvent.click(await screen.findByTestId('duty-availability-add'))
      expect(screen.getAllByTestId('duty-availability-row')).toHaveLength(1)

      await clickTab('duty-tab-availability')
      await screen.findByTestId('duty-availability-overview')
      await clickTab('duty-tab-roster')

      expect(screen.getAllByTestId('duty-availability-row')).toHaveLength(1)
    })

    it('follows the duty topic', async () => {
      mockList([shift(1, ...upcoming)])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')
      vi.mocked(useApiCall).mockClear()

      publishLiveUpdate(LiveUpdateTopic.DUTY)

      await vi.waitFor(() => {
        const urls = vi.mocked(useApiCall).mock.calls.map(([url]) => url)
        expect(urls).toContain('/general/duty')
        expect(urls).toContain('/general/duty/availability/all')
      })
    })
  })

  describe('swapping', () => {
    const upcoming = [
      '2019-11-22T16:00:00.000Z',
      '2019-11-22T18:00:00.000Z',
    ] as const

    beforeEach(() => {
      useUser().user.value.userId = 2
      grantPermissions('dutyList', 'dutyOffer', 'dutyWithdraw', 'dutyTake')
    })

    it('offers an own upcoming shift', async () => {
      mockList([shift(3, ...upcoming)])
      await renderAsyncComponent(DutyPage)
      await fireEvent.click(await screen.findByTestId('duty-offer'))

      expect(useApiCall).toHaveBeenCalledWith(
        '/general/duty/3/offer',
        { method: 'post' },
        'pages.duty.toast.offer',
      )
      expect(screen.queryByTestId('duty-take')).toBeNull()
      expect(screen.queryByTestId('duty-withdraw')).toBeNull()
    })

    it('sends one request when a swap button is clicked twice', async () => {
      const list = [shift(3, ...upcoming)]
      let answerOffer: (value: unknown) => void = vi.fn()
      vi.mocked(useApiCall).mockImplementation(async (url) => {
        if (url === '/general/duty/3/offer') {
          return await new Promise((resolve) => {
            answerOffer = resolve
          })
        }
        return answerOthers(url) ?? { shifts: list }
      })
      await renderAsyncComponent(DutyPage)
      const button = await screen.findByTestId('duty-offer')
      await fireEvent.click(button)
      await fireEvent.click(button)
      answerOffer(true)
      // the reload after the offer finishes inside this test, not in the next one
      await flushPromises()

      const offerCalls = vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/general/duty/3/offer')
      expect(offerCalls).toHaveLength(1)
    })

    it('withdraws an own offered shift', async () => {
      mockList([shift(3, ...upcoming, { offered: true })])
      await renderAsyncComponent(DutyPage)
      expect(await screen.findByTestId('duty-offered-chip')).toBeTruthy()
      expect(screen.queryByTestId('duty-offer')).toBeNull()
      await fireEvent.click(screen.getByTestId('duty-withdraw'))

      expect(useApiCall).toHaveBeenCalledWith(
        '/general/duty/3/offer',
        { method: 'delete' },
        'pages.duty.toast.withdraw',
      )
    })

    it('takes a shift offered by someone else', async () => {
      mockList([
        shift(3, ...upcoming, {
          user: { id: 9, displayName: 'Eli' },
          offered: true,
        }),
      ])
      await renderAsyncComponent(DutyPage)
      await fireEvent.click(await screen.findByTestId('duty-take'))

      expect(useApiCall).toHaveBeenCalledWith(
        '/general/duty/3/take',
        { method: 'post' },
        'pages.duty.toast.take',
      )
      expect(screen.queryByTestId('duty-offer')).toBeNull()
    })

    it('offers no take on a shift someone holds without offering it', async () => {
      mockList([shift(3, ...upcoming, { user: { id: 9, displayName: 'Eli' } })])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 3')

      expect(screen.queryByTestId('duty-take')).toBeNull()
    })

    it('lets an unassigned upcoming shift be taken', async () => {
      mockList([shift(3, ...upcoming, { user: null })])
      await renderAsyncComponent(DutyPage)

      expect(await screen.findByTestId('duty-take')).toBeTruthy()
    })

    it('drops the chip and the take once an offered shift started', async () => {
      mockList([
        shift(3, '2019-11-22T12:00:00.000Z', '2019-11-22T18:00:00.000Z', {
          user: { id: 9, displayName: 'Eli' },
          offered: true,
        }),
      ])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 3')

      // the server refuses a take once the shift runs, so the chip would promise what nobody can do
      expect(screen.queryByTestId('duty-offered-chip')).toBeNull()
      expect(screen.queryByTestId('duty-take')).toBeNull()
    })

    it('shows no take without dutyTake', async () => {
      grantPermissions('dutyList')
      mockList([shift(3, ...upcoming, { user: null })])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 3')

      expect(screen.queryByTestId('duty-take')).toBeNull()
    })

    it('reloads after a refused take', async () => {
      const list = [shift(3, ...upcoming, { user: null })]
      vi.mocked(useApiCall).mockImplementation(async (url) =>
        url === '/general/duty/3/take'
          ? null
          : (answerOthers(url) ?? { shifts: list }),
      )
      await renderAsyncComponent(DutyPage)
      await fireEvent.click(await screen.findByTestId('duty-take'))

      const listCalls = vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/general/duty')
      expect(listCalls).toHaveLength(2)
    })
  })

  describe('series', () => {
    const upcoming = [
      '2019-11-22T16:00:00.000Z',
      '2019-11-22T18:00:00.000Z',
    ] as const

    const answerDelete = (answer: unknown, list: DutyShiftEntry[]) => {
      vi.mocked(useApiCall).mockImplementation(async (url, options) =>
        url.startsWith('/general/duty/series/') && options.method === 'delete'
          ? answer
          : (answerOthers(url) ?? { shifts: list }),
      )
    }

    it('shows the series mark', async () => {
      mockList([
        shift(1, ...upcoming, { seriesId: 7 }),
        shift(2, ...upcoming, { seriesId: null }),
      ])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')

      const [inSeries, single] = screen.getAllByTestId('duty-shift')
      expect(within(inSeries).queryByTestId('duty-series-mark')).toBeTruthy()
      expect(within(single).queryByTestId('duty-series-mark')).toBeNull()
    })

    it('shows no delete of the series without dutySeriesRemove', async () => {
      mockList([shift(1, ...upcoming, { seriesId: 7 })])
      await renderAsyncComponent(DutyPage)
      await screen.findByText('Shift 1')

      expect(screen.queryByTestId('duty-delete-series')).toBeNull()
    })

    it('asks with the held shifts before deleting a series', async () => {
      grantPermissions('dutyList', 'dutySeriesRemove')
      answerDelete(
        {
          status: 'confirmNeeded',
          held: [
            {
              id: 1,
              title: 'Door',
              start: '2019-11-22T16:00:00.000Z',
              holderName: 'Alyx',
            },
          ],
        },
        [shift(1, ...upcoming, { seriesId: 7 })],
      )
      await renderAsyncComponent(DutyPage)
      await fireEvent.click(await screen.findByTestId('duty-delete-series'))

      const held = await screen.findByTestId('duty-series-held')
      expect(held.textContent).toContain('Door')
      expect(held.textContent).toContain('Alyx')
      expect(useApiCall).toHaveBeenCalledWith(
        '/general/duty/series/7',
        { method: 'delete', query: {} },
        'pages.duty.toast.seriesRemove',
      )
    })

    it('deletes after the confirmation', async () => {
      grantPermissions('dutyList', 'dutySeriesRemove')
      answerDelete(
        {
          status: 'confirmNeeded',
          held: [
            {
              id: 1,
              title: 'Door',
              start: '2019-11-22T16:00:00.000Z',
              holderName: 'Alyx',
            },
          ],
        },
        [shift(1, ...upcoming, { seriesId: 7 })],
      )
      await renderAsyncComponent(DutyPage)
      await fireEvent.click(await screen.findByTestId('duty-delete-series'))
      await screen.findByTestId('duty-series-held')
      answerDelete({ status: 'deleted', deleted: 1, kept: 0 }, [])
      await fireEvent.click(
        screen.getByRole('button', {
          name: 'pages.duty.seriesConfirm.confirm',
        }),
      )
      await flushPromises()

      expect(useApiCall).toHaveBeenCalledWith(
        '/general/duty/series/7',
        { method: 'delete', query: { confirmHeld: true } },
        'pages.duty.toast.seriesRemove',
      )
    })
  })
})
