// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import OverlayMatch from './OverlayMatch.vue'

const teams = [
  createTeam(1, { name: 'Alpha' }),
  createTeam(2, { name: 'Bravo' }),
]

const played = (id: number, status: TournamentMatchStatus) =>
  createMatch(id, {
    status,
    teams: [
      createMatchTeam(1, 0, {
        score: status === TournamentMatchStatus.DONE ? 2 : null,
      }),
      createMatchTeam(2, 1, {
        score: status === TournamentMatchStatus.DONE ? 1 : null,
      }),
    ],
  })

describe('OverlayMatch', () => {
  it('shows the marked match with the names and the scores', () => {
    renderComponent(OverlayMatch, {
      props: {
        details: createDetails({
          teams,
          matches: [played(5, TournamentMatchStatus.DONE)],
          streamMatchId: 5,
        }),
      },
    })

    const rows = screen.getAllByTestId('overlay-match-team')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Alpha')).toBeInTheDocument()
    expect(
      within(rows[0]).getByTestId('overlay-match-result'),
    ).toHaveTextContent('2')
    expect(
      within(rows[1]).getByTestId('overlay-match-result'),
    ).toHaveTextContent('1')
  })

  it('shows the running match when none is marked', () => {
    renderComponent(OverlayMatch, {
      props: {
        details: createDetails({
          teams,
          matches: [played(5, TournamentMatchStatus.READY)],
        }),
      },
    })

    expect(screen.getByTestId('overlay-match')).toBeInTheDocument()
    expect(screen.queryByTestId('overlay-match-result')).not.toBeInTheDocument()
  })

  it('waits for the first match when there is none', () => {
    renderComponent(OverlayMatch, {
      props: { details: createDetails({ teams }) },
    })

    expect(screen.getByTestId('overlay-match-waiting')).toHaveTextContent(
      'pages.overlay.waitingForMatch',
    )
  })
})
