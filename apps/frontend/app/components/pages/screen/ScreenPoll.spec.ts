// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenPoll from './ScreenPoll.vue'

const poll = (votes: (number | null)[], voters: number): PollEntry => ({
  id: 1,
  title: 'Next game',
  description: '',
  expires: '2019-11-22T14:00:00.000Z',
  createdAt: '2019-11-22T09:00:00.000Z',
  multiSelect: false,
  items: votes.map((count, index) => ({
    id: index + 1,
    name: `Game ${index + 1}`,
    votes: count,
  })),
  voters,
  ownVotes: [],
})

describe('screen poll', () => {
  it('should show the title, the options and the voters of an open poll without counts', () => {
    renderComponent(ScreenPoll, {
      props: { poll: poll([null, null], 7), isClosed: false },
    })

    expect(screen.getByTestId('screen-poll-title')).toHaveTextContent(
      'Next game',
    )
    expect(screen.getAllByTestId('screen-poll-option')).toHaveLength(2)
    expect(screen.getByTestId('screen-poll-voters')).toHaveTextContent(
      'pages.poll.voters',
    )
    expect(screen.queryByTestId('screen-poll-result')).not.toBeInTheDocument()
  })

  it('should mark every option with the top count as a winner of a closed poll', () => {
    renderComponent(ScreenPoll, {
      props: { poll: poll([5, 2, 5], 12), isClosed: true },
    })

    const results = screen.getAllByTestId('screen-poll-result')
    expect(results).toHaveLength(3)
    expect(results[0]).toHaveAttribute('data-winner', 'true')
    expect(results[1]).toHaveAttribute('data-winner', 'false')
    expect(results[2]).toHaveAttribute('data-winner', 'true')
    expect(screen.getAllByTestId('screen-poll-winner')).toHaveLength(2)
    expect(results[1]).toHaveTextContent('2')
    expect(screen.queryByTestId('screen-poll-voters')).not.toBeInTheDocument()
  })

  it('should mark no winner of a closed poll nobody voted in', () => {
    renderComponent(ScreenPoll, {
      props: { poll: poll([0, 0], 0), isClosed: true },
    })

    expect(screen.queryByTestId('screen-poll-winner')).not.toBeInTheDocument()
  })

  it('should keep the turnout view of a closed poll whose counts have not arrived', () => {
    renderComponent(ScreenPoll, {
      props: { poll: poll([null, null], 7), isClosed: true },
    })

    expect(screen.queryByTestId('screen-poll-result')).not.toBeInTheDocument()
    expect(screen.queryByTestId('screen-poll-winner')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('screen-poll-option')).toHaveLength(2)
    expect(screen.getByTestId('screen-poll-voters')).toBeInTheDocument()
  })
})
