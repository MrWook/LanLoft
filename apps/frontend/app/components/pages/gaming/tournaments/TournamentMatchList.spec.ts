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
import TournamentMatchList from './TournamentMatchList.vue'

const teams = [1, 2, 3, 4, 5, 6].map((id) => createTeam(id))

type Props = InstanceType<typeof TournamentMatchList>['$props']

const renderList = (
  matches: TournamentDetailsMatch[],
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentMatchList, {
    props: { matches, teams, ownTeamId: null, ...props },
    global: {
      mocks: { $t: translateWithParams },
    },
  })

// A match of the round robin between two teams
const duel = (
  id: number,
  round: number,
  position: number,
  first: number,
  second: number,
  overrides: Partial<TournamentDetailsMatch> = {},
) =>
  createMatch(id, {
    stage: TournamentMatchStage.ROUND,
    round,
    position,
    status: TournamentMatchStatus.READY,
    teams: [createMatchTeam(first, 0), createMatchTeam(second, 1)],
    ...overrides,
  })

const rounds = () => screen.getAllByTestId('tournament-match-list-round')
const titles = () =>
  screen
    .getAllByTestId('tournament-match-list-title')
    .map((title) => title.textContent.trim())
const namesOf = (round: HTMLElement) =>
  within(round)
    .getAllByTestId('tournament-match')
    .map((card) =>
      within(card)
        .getAllByTestId('tournament-match-team')
        .map((row) => row.textContent.trim())
        .join(' vs '),
    )

describe('TournamentMatchList', () => {
  it('should group the matches by round with a heading for each', () => {
    renderList([
      duel(1, 1, 0, 1, 2),
      duel(2, 1, 1, 3, 4),
      duel(3, 2, 0, 1, 3),
      duel(4, 2, 1, 2, 4),
    ])

    expect(titles()).toEqual([
      'pages.tournaments.stages.round {"n":1}',
      'pages.tournaments.stages.round {"n":2}',
    ])
    expect(rounds().map(namesOf)).toEqual([
      ['Team 1 vs Team 2', 'Team 3 vs Team 4'],
      ['Team 1 vs Team 3', 'Team 2 vs Team 4'],
    ])
  })

  it('should list the rounds in order and the matches of a round by position', () => {
    renderList([
      duel(4, 2, 1, 2, 4),
      duel(2, 1, 1, 3, 4),
      duel(3, 2, 0, 1, 3),
      duel(1, 1, 0, 1, 2),
    ])

    expect(titles()).toEqual([
      'pages.tournaments.stages.round {"n":1}',
      'pages.tournaments.stages.round {"n":2}',
    ])
    expect(rounds().map(namesOf)).toEqual([
      ['Team 1 vs Team 2', 'Team 3 vs Team 4'],
      ['Team 1 vs Team 3', 'Team 2 vs Team 4'],
    ])
  })

  it('should name the rounds with the key it is given', () => {
    renderList([duel(1, 1, 0, 1, 2)], {
      roundKey: 'pages.tournaments.stages.ffaRound',
    })

    expect(titles()).toEqual(['pages.tournaments.stages.ffaRound {"n":1}'])
  })

  it('should make each heading a level 3 heading below the heading of the section', () => {
    renderList([duel(1, 1, 0, 1, 2), duel(2, 2, 0, 1, 3)])

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
  })

  it('should show nothing without matches', () => {
    renderList([])

    expect(screen.queryByTestId('tournament-match-list-round')).toBeNull()
  })

  it('should emit the match of the card that is clicked', async () => {
    const matches = [duel(1, 1, 0, 1, 2), duel(2, 1, 1, 3, 4)]
    const view = renderList(matches)

    await userEvent.click(screen.getAllByTestId('tournament-match')[1])

    expect(view.emitted('select')).toEqual([[matches[1]]])
  })

  it('should mark the own team in the cards', () => {
    renderList([duel(1, 1, 0, 1, 2)], { ownTeamId: 2 })

    const [first, second] = screen.getAllByTestId('tournament-match-team')

    expect(first).not.toHaveClass('match-card__team--own')
    expect(second).toHaveClass('match-card__team--own')
  })

  it('should count the teams that move on of a finished match as 1', () => {
    renderList([
      duel(1, 1, 0, 1, 2, {
        status: TournamentMatchStatus.DONE,
        nextMatchId: 9,
        teams: [
          createMatchTeam(1, 0, { score: 2, rank: 1 }),
          createMatchTeam(2, 1, { score: 1, rank: 2 }),
        ],
      }),
    ])

    const [winner, loser] = screen.getAllByTestId('tournament-match-team')

    expect(winner).toHaveClass('match-card__team--winner')
    expect(loser).not.toHaveClass('match-card__team--winner')
  })

  it('should mark no team of a drawn match as the winner', () => {
    renderList([
      duel(1, 1, 0, 1, 2, {
        status: TournamentMatchStatus.DONE,
        teams: [
          createMatchTeam(1, 0, { score: 1, rank: 1 }),
          createMatchTeam(2, 1, { score: 1, rank: 1 }),
        ],
      }),
    ])

    screen.getAllByTestId('tournament-match-team').forEach((row) => {
      expect(row).not.toHaveClass('match-card__team--winner')
    })
    expect(
      screen.queryByText('pages.tournaments.match.winner'),
    ).not.toBeInTheDocument()
  })

  describe('the teams of a card', () => {
    const heat = (id: number, teamIds: number[]) =>
      createMatch(id, {
        stage: TournamentMatchStage.ROUND,
        round: 1,
        position: id - 1,
        status: TournamentMatchStatus.READY,
        teams: teamIds.map((teamId, slot) => createMatchTeam(teamId, slot)),
      })

    it('should show the teams of a heat when the size of a match is null', () => {
      renderList([heat(1, [1, 2, 3, 4]), heat(2, [5, 6])], {
        matchSize: null,
      })

      const [big, small] = screen.getAllByTestId('tournament-match')

      expect(within(big).getAllByTestId('tournament-match-team')).toHaveLength(
        4,
      )
      expect(
        within(small).getAllByTestId('tournament-match-team'),
      ).toHaveLength(2)
    })

    it('should show rows for the teams that are still to come when the size of a match is a number', () => {
      renderList([heat(1, [1, 2])], { matchSize: 4 })

      expect(screen.getAllByTestId('tournament-match-team')).toHaveLength(4)
    })

    it('should show two rows by default', () => {
      renderList([
        createMatch(1, {
          stage: TournamentMatchStage.ROUND,
          status: TournamentMatchStatus.PENDING,
        }),
      ])

      expect(screen.getAllByTestId('tournament-match-team')).toHaveLength(2)
    })
  })
})
