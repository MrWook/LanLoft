// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { PollItemEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import PollResults from './PollResults.vue'
import pollPalette from './pollPalette'

const items: PollItemEntry[] = [
  { id: 1, name: 'CS2', votes: 3 },
  { id: 2, name: 'Quake', votes: 1 },
  { id: 3, name: 'Unreal Tournament', votes: 0 },
]

const renderResults = (props: {
  items: PollItemEntry[]
  ownVotes?: number[]
}) => renderComponent(PollResults, { props })

const resultOf = (name: string) =>
  screen
    .getAllByTestId('poll-result')
    .find((entry) => within(entry).queryByText(name))!

describe('PollResults', () => {
  it('should draw a pie of the votes', () => {
    renderResults({ items })

    const chart = screen.getByTestId('poll-results-chart')
    expect(chart).toHaveClass('v-pie')
    expect(chart.querySelectorAll('.v-pie-segment')).toHaveLength(3)
  })

  it('should list every item with its votes and its share, in the order of the poll', () => {
    useI18n().locale.value = 'en'

    renderResults({ items })

    expect(
      screen
        .getAllByTestId('poll-result-name')
        .map((name) => name.textContent.trim()),
    ).toEqual(['CS2', 'Quake', 'Unreal Tournament'])
    expect(
      screen
        .getAllByTestId('poll-result-count')
        .map((count) => count.textContent.trim()),
    ).toEqual(['3 · 75%', '1 · 25%', '0 · 0%'])
  })

  it('should show the total of the votes in the middle', () => {
    renderResults({ items })

    expect(screen.getByTestId('poll-results-total')).toHaveTextContent(
      /^4\s*pages\.poll\.votes$/,
    )
  })

  it('should give every item a color of its own', () => {
    renderResults({ items })

    const swatches = screen
      .getAllByTestId('poll-result')
      .map(
        (entry) =>
          entry.querySelector<HTMLElement>('.poll-results__swatch')!.style
            .backgroundColor,
      )
    expect(swatches).toHaveLength(3)
    expect(new Set(swatches).size).toBe(3)
    expect(pollPalette).toHaveLength(20)
    expect(new Set(pollPalette).size).toBe(20)
  })

  it('should mark the own choices', () => {
    renderResults({ items, ownVotes: [2] })

    expect(
      within(resultOf('Quake')).getByTestId('poll-result-own-vote'),
    ).toBeInTheDocument()
    expect(
      within(resultOf('Quake')).getByText('pages.poll.ownVote'),
    ).toHaveClass('d-sr-only')
    expect(
      within(resultOf('CS2')).queryByTestId('poll-result-own-vote'),
    ).not.toBeInTheDocument()
  })

  it('should say that nobody voted instead of drawing an empty pie', () => {
    renderResults({
      items: items.map((item) => ({ ...item, votes: 0 })),
    })

    expect(screen.getByTestId('poll-results-empty')).toHaveTextContent(
      'pages.poll.noVotes',
    )
    expect(screen.queryByTestId('poll-results-chart')).not.toBeInTheDocument()
  })
})
