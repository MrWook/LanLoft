// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { type TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { cellTexts, tableRows } from '~~/tests/utils/tournamentTable'
import { createStandingRow, createTeam } from '~~/tests/utils/tournamentDetails'
import TournamentLeagueTable from './TournamentLeagueTable.vue'

const teams = [1, 2, 3, 4].map((id) => createTeam(id))

type Props = InstanceType<typeof TournamentLeagueTable>['$props']

const renderTable = (
  rows: TournamentStandingRow[],
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentLeagueTable, {
    props: { rows, teams, ownTeamId: null, ...props },
  })

// Team 1 won twice, team 2 won and lost, team 3 drew and lost, team 4 lost twice
const standings = () => [
  createStandingRow(1, {
    place: 1,
    played: 2,
    wins: 2,
    scoreFor: 5,
    scoreAgainst: 2,
    points: 6,
  }),
  createStandingRow(2, {
    place: 2,
    played: 2,
    wins: 1,
    losses: 1,
    scoreFor: 3,
    scoreAgainst: 3,
    points: 3,
  }),
  createStandingRow(3, {
    place: 3,
    played: 2,
    draws: 1,
    losses: 1,
    scoreFor: 1,
    scoreAgainst: 2,
    points: 1,
  }),
  createStandingRow(4, {
    place: 4,
    played: 2,
    losses: 2,
    scoreFor: 0,
    scoreAgainst: 2,
    points: 0,
  }),
]

describe('TournamentLeagueTable', () => {
  it('should head the columns with the place, team, matches, results, score, difference and points', () => {
    renderTable(standings())

    expect(
      screen
        .getAllByRole('columnheader')
        .map((header) => header.textContent.trim()),
    ).toEqual([
      'pages.tournaments.table.place',
      'pages.tournaments.table.team',
      'pages.tournaments.table.played',
      'pages.tournaments.table.wins',
      'pages.tournaments.table.draws',
      'pages.tournaments.table.losses',
      'pages.tournaments.table.score',
      'pages.tournaments.table.difference',
      'pages.tournaments.table.points',
    ])
  })

  it.each(['played', 'wins', 'draws', 'losses', 'difference', 'points'])(
    'should spell the abbreviated heading %s out in a title',
    (column) => {
      renderTable(standings())

      expect(
        screen.getByTitle(`pages.tournaments.table.${column}Full`),
      ).toHaveTextContent(`pages.tournaments.table.${column}`)
    },
  )

  it('should show a row per team in the order of the rows', () => {
    renderTable(standings())

    expect(tableRows().map(cellTexts)).toEqual([
      ['1', 'Team 1', '2', '2', '0', '0', '5:2', '+3', '6'],
      ['2', 'Team 2', '2', '1', '0', '1', '3:3', '0', '3'],
      ['3', 'Team 3', '2', '0', '1', '1', '1:2', '-1', '1'],
      ['4', 'Team 4', '2', '0', '0', '2', '0:2', '-2', '0'],
    ])
  })

  it('should show a dash for a team without a place and a missing number of points', () => {
    renderTable([createStandingRow(1), createStandingRow(2)])

    expect(cellTexts(tableRows()[0]).slice(0, 2)).toEqual(['–', 'Team 1'])
    expect(cellTexts(tableRows()[0]).at(-1)).toBe('–')
  })

  it('should tell a team the list does not know', () => {
    renderTable([createStandingRow(99, { place: 1, points: 0 })])

    expect(cellTexts(tableRows()[0])[1]).toBe(
      'pages.tournaments.match.unknownTeam',
    )
  })

  it('should keep equal places equal', () => {
    renderTable([
      createStandingRow(1, { place: 1, points: 4 }),
      createStandingRow(2, { place: 2, points: 3 }),
      createStandingRow(3, { place: 2, points: 3 }),
      createStandingRow(4, { place: 4, points: 0 }),
    ])

    expect(tableRows().map((row) => cellTexts(row)[0])).toEqual([
      '1',
      '2',
      '2',
      '4',
    ])
  })

  describe('the teams that go through', () => {
    const advancing = () =>
      tableRows().map(
        (row) =>
          within(row).queryAllByTestId('tournament-table-advancing').length > 0,
      )

    it('should mark the first rows as many as advance', () => {
      renderTable(standings(), { advanceCount: 2 })

      expect(advancing()).toEqual([true, true, false, false])
    })

    it('should mark no row without a number of teams that advance', () => {
      renderTable(standings())

      expect(advancing()).toEqual([false, false, false, false])
    })

    it('should mark all rows when more advance than there are', () => {
      renderTable(standings(), { advanceCount: 10 })

      expect(advancing()).toEqual([true, true, true, true])
    })

    it('should tell the mark in words, not by color alone', () => {
      renderTable(standings(), { advanceCount: 1 })

      expect(
        within(tableRows()[0]).getByText('pages.tournaments.table.goesThrough'),
      ).toBeInTheDocument()
      expect(
        within(tableRows()[1]).queryByText(
          'pages.tournaments.table.goesThrough',
        ),
      ).not.toBeInTheDocument()
    })
  })

  describe('the own team', () => {
    it('should mark the row of the team and tell it in words', () => {
      renderTable(standings(), { ownTeamId: 3 })

      expect(
        tableRows().map((row) => row.getAttribute('aria-current')),
      ).toEqual([null, null, 'true', null])
      expect(
        within(tableRows()[2]).getByText('pages.tournaments.teams.ownTeam'),
      ).toBeInTheDocument()
      expect(
        screen.getAllByText('pages.tournaments.teams.ownTeam'),
      ).toHaveLength(1)
    })

    it('should mark no row without an own team', () => {
      renderTable(standings(), { ownTeamId: null })

      expect(
        tableRows().filter((row) => row.hasAttribute('aria-current')),
      ).toHaveLength(0)
    })
  })
})
