// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { OwnDutyAvailability } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import DutyAvailabilityCard from './DutyAvailabilityCard.vue'

vi.mock('~/composables/utils/useApiCall')

// Berlin is two hours ahead of UTC in October, so Saturday 08:00 to 12:00 there is 06:00 to 10:00 UTC
const saturdayMorning = {
  start: '2026-10-17T06:00:00.000Z',
  end: '2026-10-17T10:00:00.000Z',
  note: null,
}

const mockApi = (own: OwnDutyAvailability) => {
  vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
    options.method === 'put' ? options.body : own,
  )
}

const putCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(([, options]) => options.method === 'put')

const field = (row: HTMLElement, name: string) =>
  within(row).getByTestId(`duty-availability-${name}`)

const choose = async (row: HTMLElement, name: string, option: string) => {
  await userEvent.click(within(field(row, name)).getAllByRole('combobox')[0])
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

const renderCard = async (own: OwnDutyAvailability) => {
  mockApi(own)
  const view = renderComponent(DutyAvailabilityCard)
  await waitFor(() => {
    expect(useApiCall).toHaveBeenCalledTimes(1)
  })
  return view
}

describe('DutyAvailabilityCard', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    const i18n = useI18n()
    vi.stubGlobal('useI18n', () => ({
      ...i18n,
      d: (date: Date, options: { timeZone?: string }) =>
        new Intl.DateTimeFormat('en', {
          weekday: 'long',
          timeZone: options.timeZone,
        }).format(date),
    }))
    const { settings } = useSettings()
    settings.value.config.timeZone = 'Europe/Berlin'
    settings.value.config.lanPartyStart = new Date('2026-10-16T00:00:00Z')
    settings.value.config.lanPartyEnd = new Date('2026-10-18T00:00:00Z')
  })

  it("adds, edits and removes ranges in the party's zone", async () => {
    await renderCard({ ranges: [saturdayMorning], preferences: 'mornings' })

    const [first] = await screen.findAllByTestId('duty-availability-row')
    expect(field(first, 'start')).toHaveTextContent('08:00')
    expect(field(first, 'end')).toHaveTextContent('12:00')
    expect(
      screen.getByLabelText('pages.duty.availability.preferences'),
    ).toHaveValue('mornings')

    await userEvent.click(screen.getByTestId('duty-availability-add'))
    const second = screen.getAllByTestId('duty-availability-row')[1]
    await choose(second, 'start', '13:00')
    await choose(second, 'end', '15:00')
    await userEvent.click(screen.getByTestId('duty-availability-save'))

    await waitFor(() => {
      expect(putCalls()).toHaveLength(1)
    })
    expect(putCalls()[0][1].body).toEqual({
      ranges: [
        saturdayMorning,
        {
          start: '2026-10-17T11:00:00.000Z',
          end: '2026-10-17T13:00:00.000Z',
          note: null,
        },
      ],
      preferences: 'mornings',
    })

    await userEvent.click(
      within(screen.getAllByTestId('duty-availability-row')[0]).getByTestId(
        'duty-availability-remove',
      ),
    )
    await userEvent.click(screen.getByTestId('duty-availability-save'))

    await waitFor(() => {
      expect(putCalls()).toHaveLength(2)
    })
    expect(putCalls()[1][1].body).toEqual({
      ranges: [
        {
          start: '2026-10-17T11:00:00.000Z',
          end: '2026-10-17T13:00:00.000Z',
          note: null,
        },
      ],
      preferences: 'mornings',
    })
  })

  it('merges abutting ranges before saving', async () => {
    await renderCard({ ranges: [saturdayMorning], preferences: '' })
    await screen.findAllByTestId('duty-availability-row')

    // the new row starts where the first one ends, at 12:00
    await userEvent.click(screen.getByTestId('duty-availability-add'))
    await userEvent.click(screen.getByTestId('duty-availability-save'))

    await waitFor(() => {
      expect(putCalls()).toHaveLength(1)
    })
    expect(putCalls()[0][1].body).toEqual({
      ranges: [
        {
          start: '2026-10-17T06:00:00.000Z',
          end: '2026-10-17T13:00:00.000Z',
          note: null,
        },
      ],
      preferences: '',
    })
  })

  it('flags overlapping rows and disables Save', async () => {
    await renderCard({ ranges: [saturdayMorning], preferences: '' })
    await screen.findAllByTestId('duty-availability-row')

    await userEvent.click(screen.getByTestId('duty-availability-add'))
    const second = screen.getAllByTestId('duty-availability-row')[1]
    expect(screen.queryByText('pages.duty.availability.overlaps')).toBeNull()

    await choose(second, 'start', '10:00')

    expect(
      screen.getAllByText('pages.duty.availability.overlaps'),
    ).toHaveLength(2)
    expect(screen.getByTestId('duty-availability-save')).toBeDisabled()

    await choose(second, 'start', '12:00')

    expect(screen.queryByText('pages.duty.availability.overlaps')).toBeNull()
    expect(screen.getByTestId('duty-availability-save')).toBeEnabled()
  })

  it('adds the row after 24:00 on the next party day', async () => {
    await renderCard({
      ranges: [
        {
          start: '2026-10-16T20:00:00.000Z',
          end: '2026-10-16T22:00:00.000Z',
          note: null,
        },
      ],
      preferences: '',
    })
    await screen.findAllByTestId('duty-availability-row')

    await userEvent.click(screen.getByTestId('duty-availability-add'))

    const second = screen.getAllByTestId('duty-availability-row')[1]
    expect(field(second, 'day')).toHaveTextContent('Saturday')
    expect(field(second, 'start')).toHaveTextContent('00:00')
  })

  it("shows the server's refusal", async () => {
    mockApi({ ranges: [saturdayMorning], preferences: '' })
    vi.mocked(useApiCall).mockImplementation(
      async (_url, options, _message, onError) => {
        if (options.method !== 'put') {
          return { ranges: [saturdayMorning], preferences: '' }
        }
        onError?.('dutyAvailabilityInvalid')
        return null
      },
    )
    renderComponent(DutyAvailabilityCard)
    await screen.findAllByTestId('duty-availability-row')

    await userEvent.click(screen.getByTestId('duty-availability-save'))

    expect(
      await screen.findByTestId('duty-availability-refusal'),
    ).toHaveTextContent('fetch.errors.dutyAvailabilityInvalid')
  })

  it('keeps Save disabled while the own entry loads', async () => {
    const pending = Promise.withResolvers<OwnDutyAvailability>()
    vi.mocked(useApiCall).mockImplementation(() => pending.promise)
    renderComponent(DutyAvailabilityCard)

    expect(screen.getByTestId('duty-availability-save')).toBeDisabled()
    expect(screen.queryByTestId('duty-availability-add')).toBeNull()

    pending.resolve({ ranges: [], preferences: '' })
    await screen.findByTestId('duty-availability-add')
    expect(screen.getByTestId('duty-availability-save')).toBeEnabled()
  })

  it('shows a retry after a failed load and keeps Save disabled', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(undefined)
    renderComponent(DutyAvailabilityCard)

    await screen.findByTestId('duty-availability-load-failed')
    expect(screen.getByTestId('duty-availability-save')).toBeDisabled()
    expect(putCalls()).toHaveLength(0)

    vi.mocked(useApiCall).mockResolvedValueOnce({
      ranges: [],
      preferences: 'later',
    })
    await userEvent.click(screen.getByTestId('duty-availability-retry'))

    await screen.findByTestId('duty-availability-add')
    expect(screen.queryByTestId('duty-availability-load-failed')).toBeNull()
    expect(screen.getByTestId('duty-availability-save')).toBeEnabled()
  })
})
