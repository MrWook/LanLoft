// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import TimetableLegend from './TimetableLegend.vue'

describe('TimetableLegend', () => {
  it('should name every status of the events with its color', () => {
    renderComponent(TimetableLegend)

    const legend = screen.getByRole('list', {
      name: 'pages.timetable.legend.label',
    })
    const entries = within(legend)
      .getAllByRole('listitem')
      .map((entry) => [
        entry.textContent.trim(),
        within(entry).getByTestId(/^timetable-legend-/).className,
      ])
    expect(entries).toEqual([
      [
        'pages.timetable.legend.upcoming',
        expect.stringContaining('bg-cyan-darken-4'),
      ],
      [
        'pages.timetable.legend.running',
        expect.stringContaining('bg-green-darken-3'),
      ],
      [
        'pages.timetable.legend.past',
        expect.stringContaining('bg-grey-darken-3'),
      ],
    ])
  })
})
