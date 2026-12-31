// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TournamentDetailsMatch } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createMatch,
  createMatchTeam,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentSwissRounds from './TournamentSwissRounds.vue'

const { ROUND } = TournamentMatchStage
const { READY, DONE } = TournamentMatchStatus

const teams = [1, 2, 3, 4, 5].map((id) => createTeam(id))

const pairing = (
  id: number,
  round: number,
  position: number,
  teamIds: number[],
  overrides: Partial<TournamentDetailsMatch> = {},
) =>
  createMatch(id, {
    stage: ROUND,
    round,
    position,
    status: READY,
    teams: teamIds.map((teamId, slot) => createMatchTeam(teamId, slot)),
    ...overrides,
  })

// Five teams: in each round two pairings and a bye for the fifth
const matches = () => [
  pairing(1, 1, 0, [1, 2], { status: DONE }),
  pairing(2, 1, 1, [3, 4], { status: DONE }),
  pairing(3, 1, 2, [5], { status: DONE, isBye: true }),
  pairing(4, 2, 0, [1, 5]),
  pairing(5, 2, 1, [2, 3]),
  pairing(6, 2, 2, [4], { status: DONE, isBye: true }),
]

const renderRounds = (all: TournamentDetailsMatch[] = matches()) =>
  renderComponent(TournamentSwissRounds, {
    props: { matches: all, teams, ownTeamId: null },
    global: { mocks: { $t: translateWithParams } },
  })

const roundsShown = () => screen.getAllByTestId('tournament-match-list-round')
const teamsOf = (card: HTMLElement) =>
  within(card)
    .getAllByTestId('tournament-match-team')
    .map((row) => row.textContent.replace(/\s+/g, ' ').trim())

describe('TournamentSwissRounds', () => {
  it('lists the pairings per round', () => {
    renderRounds()

    expect(
      screen
        .getAllByTestId('tournament-match-list-title')
        .map((title) => title.textContent.trim()),
    ).toEqual([
      'pages.tournaments.stages.swissRound {"n":1}',
      'pages.tournaments.stages.swissRound {"n":2}',
    ])
    const [first, second] = roundsShown()
    expect(within(first).getAllByTestId('tournament-match')).toHaveLength(3)
    expect(
      within(second).getAllByTestId('tournament-match').map(teamsOf),
    ).toEqual([
      ['Team 1', 'Team 5'],
      ['Team 2', 'Team 3'],
      ['Team 4', 'pages.tournaments.match.bye'],
    ])
  })

  it('marks the bye', () => {
    renderRounds()

    const byes = screen
      .getAllByTestId('tournament-match')
      .filter((card) => card.classList.contains('match-card--bye'))
    expect(byes).toHaveLength(2)
    expect(byes[0]).toHaveTextContent('Team 5')
    expect(byes[0]).toHaveTextContent('pages.tournaments.match.bye')
    expect(byes[1]).toHaveTextContent('Team 4')
  })

  it('selects the match of the card that is clicked', async () => {
    const all = matches()
    const view = renderRounds(all)

    await userEvent.click(screen.getAllByTestId('tournament-match')[3])

    expect(view.emitted('select')).toEqual([[all[3]]])
  })
})
