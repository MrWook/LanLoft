// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { type TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { createStandingRow, createTeam } from '~~/tests/utils/tournamentDetails'
import TournamentLeaderboard from './TournamentLeaderboard.vue'

const teams = [1, 2, 3].map((id) => createTeam(id))

type Props = InstanceType<typeof TournamentLeaderboard>['$props']

const renderLeaderboard = (
  rows: TournamentStandingRow[],
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentLeaderboard, {
    props: { rows, teams, rounds: 3, ownTeamId: null, ...props },
    global: {
      mocks: {
        // with the parameters, so the specs see the number of the round
        $t: (key: string, params: Record<string, unknown> = {}) =>
          Object.keys(params).length > 0
            ? `${key} ${JSON.stringify(params)}`
            : key,
      },
    },
  })

// After two of three rounds: team 2 has the most points, team 1 and 3 share the second place
const standings = () => [
  createStandingRow(2, {
    place: 1,
    points: 18,
    roundValues: [10, 8, null],
  }),
  createStandingRow(1, {
    place: 2,
    points: 14,
    roundValues: [8, 6, null],
  }),
  createStandingRow(3, {
    place: 2,
    points: 14,
    roundValues: [6, 8, null],
  }),
]

const rows = () => screen.getAllByTestId('tournament-table-row')
const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())

describe('TournamentLeaderboard', () => {
  it('should head a column per round between the team and the total', () => {
    renderLeaderboard(standings())

    expect(
      screen
        .getAllByRole('columnheader')
        .map((header) => header.textContent.trim()),
    ).toEqual([
      'pages.tournaments.table.place',
      'pages.tournaments.table.team',
      'pages.tournaments.table.round {"n":1}',
      'pages.tournaments.table.round {"n":2}',
      'pages.tournaments.table.round {"n":3}',
      'pages.tournaments.table.total',
    ])
  })

  it('should show the place, the value of each round and the total of a team', () => {
    renderLeaderboard(standings())

    expect(rows().map(cellsOf)).toEqual([
      ['1', 'Team 2', '10', '8', '–', '18'],
      ['2', 'Team 1', '8', '6', '–', '14'],
      ['2', 'Team 3', '6', '8', '–', '14'],
    ])
  })

  it('should show a value of 0 as 0 and a round that was not played as a dash', () => {
    renderLeaderboard([
      createStandingRow(1, { place: 1, points: 0, roundValues: [0, null, 0] }),
    ])

    expect(cellsOf(rows()[0])).toEqual(['1', 'Team 1', '0', '–', '0', '0'])
  })

  it('should show a dash for every round of a team without values and for a missing place', () => {
    renderLeaderboard([createStandingRow(1, { points: 0 })])

    expect(cellsOf(rows()[0])).toEqual(['–', 'Team 1', '–', '–', '–', '0'])
  })

  it('should have as many columns as rounds', () => {
    renderLeaderboard(
      [createStandingRow(1, { place: 1, points: 5, roundValues: [5, null] })],
      { rounds: 2 },
    )

    expect(screen.getAllByRole('columnheader')).toHaveLength(5)
    expect(cellsOf(rows()[0])).toEqual(['1', 'Team 1', '5', '–', '5'])
  })

  it('should tell a team the list does not know', () => {
    renderLeaderboard([
      createStandingRow(99, { place: 1, points: 0, roundValues: [0, 0, 0] }),
    ])

    expect(cellsOf(rows()[0])[1]).toBe('pages.tournaments.match.unknownTeam')
  })

  it('should mark the row of the own team and tell it in words', () => {
    renderLeaderboard(standings(), { ownTeamId: 1 })

    expect(rows().map((row) => row.getAttribute('aria-current'))).toEqual([
      null,
      'true',
      null,
    ])
    expect(
      within(rows()[1]).getByText('pages.tournaments.teams.ownTeam'),
    ).toBeInTheDocument()
  })
})
