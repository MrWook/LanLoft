// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  cellTexts,
  headerTexts,
  tableRows,
} from '~~/tests/utils/tournamentTable'
import translateWithParams from '~~/tests/utils/translateWithParams'
import { createStandingRow, createTeam } from '~~/tests/utils/tournamentDetails'
import { TournamentTeamStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTable from './TournamentTable.vue'
import type { TournamentTableColumn } from './tournamentTableColumn'

const teams = [1, 2, 3].map((id) => createTeam(id))

type Props = InstanceType<typeof TournamentTable>['$props']

const renderTable = (
  rows: TournamentStandingRow[],
  columns: TournamentTableColumn[] = [],
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentTable, {
    props: { rows, teams, columns, ownTeamId: null, ...props },
    global: { mocks: { $t: translateWithParams } },
  })

const wins: TournamentTableColumn = {
  key: 'wins',
  label: { key: 'label.wins' },
  title: { key: 'title.wins' },
  value: (row) => row.wins,
}
const points: TournamentTableColumn = {
  key: 'points',
  label: { key: 'label.points', params: { n: 3 } },
  isTotal: true,
  value: (row) => row.points,
}

describe('TournamentTable', () => {
  it('should show the place and the team of every row without columns', () => {
    renderTable([
      createStandingRow(2, { place: 1 }),
      createStandingRow(1, { place: 2 }),
    ])

    expect(headerTexts()).toEqual([
      'pages.tournaments.table.place',
      'pages.tournaments.table.team',
    ])
    expect(tableRows().map(cellTexts)).toEqual([
      ['1', 'Team 2'],
      ['2', 'Team 1'],
    ])
  })

  it('should add a heading and a cell per column, with the value of the row', () => {
    renderTable(
      [
        createStandingRow(1, { place: 1, wins: 2, points: 6 }),
        createStandingRow(2, { place: 2, wins: 0, points: 0 }),
      ],
      [wins, points],
    )

    expect(headerTexts()).toEqual([
      'pages.tournaments.table.place',
      'pages.tournaments.table.team',
      'label.wins',
      'label.points {"n":3}',
    ])
    expect(tableRows().map(cellTexts)).toEqual([
      ['1', 'Team 1', '2', '6'],
      ['2', 'Team 2', '0', '0'],
    ])
  })

  it('should show a dash for a value that is null and for a missing place', () => {
    renderTable([createStandingRow(1)], [points])

    expect(cellTexts(tableRows()[0])).toEqual(['–', 'Team 1', '–'])
  })

  it('should spell a heading out in a title only when the column has one', () => {
    renderTable([createStandingRow(1)], [wins, points])

    expect(screen.getByTitle('title.wins')).toHaveTextContent('label.wins')
    expect(screen.getAllByTitle(/.+/)).toHaveLength(1)
  })

  it('should name an abbreviated heading by its full word, which touch and screen reader users get as well', () => {
    renderTable([createStandingRow(1)], [wins, points])

    const header = screen.getByRole('columnheader', { name: 'title.wins' })
    expect(within(header).getByText('label.wins')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(within(header).getByText('title.wins')).toHaveClass('d-sr-only')
    expect(
      screen.getByRole('columnheader', { name: 'label.points {"n":3}' }),
    ).toBeInTheDocument()
  })

  it('should put the column of the total in bold', () => {
    renderTable([createStandingRow(1, { points: 4, wins: 1 })], [wins, points])

    const [, , winsCell, pointsCell] = within(tableRows()[0]).getAllByRole(
      'cell',
    )

    expect(winsCell).not.toHaveClass('tournament-table__total')
    expect(pointsCell).toHaveClass('tournament-table__total')
  })

  it('should tell a team the list does not know', () => {
    renderTable([createStandingRow(99, { place: 1 })])

    expect(cellTexts(tableRows()[0])[1]).toBe(
      'pages.tournaments.match.unknownTeam',
    )
  })

  it('should mark the own team in words and with aria-current', () => {
    renderTable(
      [createStandingRow(1, { place: 1 }), createStandingRow(2, { place: 2 })],
      [],
      { ownTeamId: 2 },
    )

    expect(tableRows().map((row) => row.getAttribute('aria-current'))).toEqual([
      null,
      'true',
    ])
    expect(
      within(tableRows()[1]).getByText('pages.tournaments.teams.ownTeam'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('pages.tournaments.teams.ownTeam')).toHaveLength(
      1,
    )
  })

  it('should mark the first rows that go through with an icon and in words', () => {
    renderTable(
      [1, 2, 3].map((teamId) => createStandingRow(teamId, { place: teamId })),
      [],
      { advanceCount: 2 },
    )

    expect(
      tableRows().map(
        (row) =>
          within(row).queryAllByTestId('tournament-table-advancing').length,
      ),
    ).toEqual([1, 1, 0])
    expect(
      screen.getAllByText('pages.tournaments.table.goesThrough'),
    ).toHaveLength(2)
  })

  it('should mark the best teams still playing, passing over a team that dropped out', () => {
    // 1 dropped out on top of the table, so 2 and 3 take the two spots and 4 goes through no more
    renderTable(
      [1, 2, 3, 4].map((teamId) =>
        createStandingRow(teamId, { place: teamId }),
      ),
      [],
      {
        advanceCount: 2,
        teams: [
          createTeam(1, { status: TournamentTeamStatus.WITHDRAWN }),
          ...[2, 3, 4].map((id) => createTeam(id)),
        ],
      },
    )

    expect(
      tableRows().map(
        (row) =>
          within(row).queryAllByTestId('tournament-table-advancing').length,
      ),
    ).toEqual([0, 1, 1, 0])
  })

  it('should mark no row that goes through by default', () => {
    renderTable([createStandingRow(1, { place: 1 })])

    expect(screen.queryAllByTestId('tournament-table-advancing')).toHaveLength(
      0,
    )
  })
})
