// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import DutyAvailabilityOverview from './DutyAvailabilityOverview.vue'

describe('DutyAvailabilityOverview', () => {
  beforeEach(() => {
    const i18n = useI18n()
    vi.stubGlobal('useI18n', () => ({
      ...i18n,
      d: (date: Date, options: { timeZone?: string }) =>
        new Intl.DateTimeFormat('en', {
          weekday: 'short',
          timeZone: options.timeZone,
        }).format(date),
    }))
    useSettings().settings.value.config.timeZone = 'Europe/Berlin'
  })

  it('lists the ranges per helper and day', () => {
    renderComponent(DutyAvailabilityOverview, {
      props: {
        availability: [
          {
            userId: 2,
            displayName: 'Alyx',
            preferences: 'not at the entrance',
            ranges: [
              {
                start: '2026-10-17T06:00:00.000Z',
                end: '2026-10-17T10:00:00.000Z',
                note: null,
              },
              {
                // 23:00 to 01:00 in Berlin, so it falls on two days
                start: '2026-10-17T21:00:00.000Z',
                end: '2026-10-17T23:00:00.000Z',
                note: 'late',
              },
            ],
          },
          {
            userId: 3,
            displayName: 'Barney',
            preferences: '',
            ranges: [],
          },
        ],
      },
    })

    const [alyx, barney] = screen.getAllByTestId('duty-availability-helper')
    expect(within(alyx).getByText('Alyx')).toBeTruthy()
    expect(
      within(alyx).getByTestId('duty-availability-helper-preferences'),
    ).toHaveTextContent('not at the entrance')
    expect(
      within(alyx)
        .getAllByTestId('duty-availability-chip')
        .map((chip) => chip.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual([
      'Sat 08:00–12:00',
      'Sat 23:00–24:00 (late)',
      'Sun 00:00–01:00 (late)',
    ])
    expect(within(alyx).getAllByTestId('duty-availability-bar')).toHaveLength(3)
    expect(within(barney).queryByTestId('duty-availability-chip')).toBeNull()
  })

  it('gives every helper the same days on the axis', () => {
    renderComponent(DutyAvailabilityOverview, {
      props: {
        availability: [
          {
            userId: 2,
            displayName: 'Alyx',
            preferences: '',
            ranges: [
              {
                start: '2026-10-17T06:00:00.000Z',
                end: '2026-10-17T10:00:00.000Z',
                note: null,
              },
            ],
          },
          {
            userId: 3,
            displayName: 'Barney',
            preferences: '',
            ranges: [
              {
                start: '2026-10-19T06:00:00.000Z',
                end: '2026-10-19T10:00:00.000Z',
                note: null,
              },
            ],
          },
        ],
      },
    })

    const [alyx, barney] = screen.getAllByTestId('duty-availability-axis')
    const days = (axis: HTMLElement) =>
      Array.from(axis.querySelectorAll('.overview-axis__day')).map((day) =>
        day.textContent.trim(),
      )
    // the days of both helpers, whatever the party's dates add
    expect(days(alyx)).toEqual(expect.arrayContaining(['Sat', 'Mon']))
    expect(days(barney)).toEqual(days(alyx))
  })

  it('says that nobody entered a time', () => {
    renderComponent(DutyAvailabilityOverview, { props: { availability: [] } })

    expect(screen.getByTestId('duty-availability-none')).toBeTruthy()
  })
})
