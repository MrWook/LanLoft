// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { TournamentTeamStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  cellTexts,
  headerTexts,
  tableRows,
} from '~~/tests/utils/tournamentTable'
import { createStandingRow, createTeam } from '~~/tests/utils/tournamentDetails'
import TournamentSwissTable from './TournamentSwissTable.vue'

const table = 'pages.tournaments.table'

// Two rounds of four teams: team 1 won both, team 2 won and drew, team 3 drew and lost, team 4 dropped out
const standings = (): TournamentStandingRow[] => [
  createStandingRow(1, {
    place: 1,
    played: 2,
    wins: 2,
    points: 2,
    tiebreaks: { buchholz: 1.5, medianBuchholz: 1.5, sonnebornBerger: 1.5 },
  }),
  createStandingRow(2, {
    place: 2,
    played: 2,
    wins: 1,
    draws: 1,
    points: 1.5,
    tiebreaks: { buchholz: 1, medianBuchholz: 1, sonnebornBerger: 0.75 },
  }),
  createStandingRow(3, {
    place: 3,
    played: 2,
    draws: 1,
    losses: 1,
    points: 0.5,
    tiebreaks: { buchholz: 3.5, medianBuchholz: 3.5, sonnebornBerger: 0.75 },
  }),
  createStandingRow(4, {
    place: 4,
    played: 2,
    losses: 2,
    points: 0,
    tiebreaks: { buchholz: 2, medianBuchholz: 2, sonnebornBerger: 0 },
  }),
]

const teams = [
  createTeam(1, { status: TournamentTeamStatus.PLAYING }),
  createTeam(2, { status: TournamentTeamStatus.PLAYING }),
  createTeam(3, { status: TournamentTeamStatus.PLAYING }),
  createTeam(4, { status: TournamentTeamStatus.WITHDRAWN }),
]

const renderTable = (advanceCount = 0) =>
  renderComponent(TournamentSwissTable, {
    props: { rows: standings(), teams, ownTeamId: null, advanceCount },
  })

describe('TournamentSwissTable', () => {
  it('shows the tiebreak columns', () => {
    renderTable()

    expect(headerTexts()).toEqual([
      `${table}.place`,
      `${table}.team`,
      `${table}.played`,
      `${table}.wins`,
      `${table}.draws`,
      `${table}.losses`,
      `${table}.points`,
      `${table}.buchholz`,
      `${table}.medianBuchholz`,
      `${table}.sonnebornBerger`,
    ])
    expect(cellTexts(tableRows()[1])).toEqual([
      '2',
      'Team 2',
      '2',
      '1',
      '1',
      '0',
      '1.5',
      '1',
      '1',
      '0.75',
    ])
  })

  it('shows no tiebreak before the rows have one', () => {
    renderComponent(TournamentSwissTable, {
      props: {
        rows: [createStandingRow(1), createStandingRow(2)],
        teams,
        ownTeamId: null,
      },
    })

    expect(cellTexts(tableRows()[0]).slice(-4)).toEqual(['–', '–', '–', '–'])
  })

  it('marks a withdrawn team', () => {
    renderTable()

    const markers = screen.getAllByTestId('tournament-table-withdrawn')
    expect(markers).toHaveLength(1)
    expect(
      within(tableRows()[3]).getByTestId('tournament-table-withdrawn'),
    ).toHaveTextContent(`${table}.withdrawn`)
  })

  it('marks the teams of the top cut as going through', () => {
    renderTable(2)

    expect(
      tableRows().map(
        (row) =>
          within(row).queryAllByTestId('tournament-table-advancing').length > 0,
      ),
    ).toEqual([true, true, false, false])
  })
})
