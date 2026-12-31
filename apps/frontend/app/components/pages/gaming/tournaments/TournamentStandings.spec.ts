// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  cellTexts,
  headerTexts,
  tableRows,
} from '~~/tests/utils/tournamentTable'
import {
  createDetails,
  createStandingRow,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentStandings from './TournamentStandings.vue'

const {
  SINGLE_ELIMINATION,
  PLACEMENT_ELIMINATION,
  DOUBLE_ELIMINATION,
  GROUPS_PLAYOFFS,
  ROUND_ROBIN,
  SWISS,
  FFA_RANK_POINTS,
  FFA_SCORE,
} = TournamentMode

const teams = Array.from({ length: 8 }, (_, index) => createTeam(index + 1))

const renderStandings = (
  mode: TournamentMode,
  overrides: Partial<Omit<TournamentDetails, 'tournament'>> = {},
  settings: TournamentSettings = {},
) =>
  renderComponent(TournamentStandings, {
    props: {
      details: createDetails({
        tournament: {
          mode,
          status: TournamentStatus.DONE,
          settings: toServedTournamentSettings(mode, settings),
        },
        teams,
        ...overrides,
      }),
    },
  })

// Eight teams that went out of an elimination tournament: two shared the 5th place
const finalStandings = () =>
  [
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 3],
    [5, 5],
    [6, 5],
    [7, 7],
    [8, 7],
  ].map(([teamId, place]) => createStandingRow(teamId, { place }))

const hint = 'pages.tournaments.standings.hint'

describe('TournamentStandings', () => {
  it('should have the test id of the standings tab on its root', () => {
    renderStandings(SINGLE_ELIMINATION)

    expect(screen.getByTestId('tournament-standings')).toBeInTheDocument()
  })

  it('should put the places under a level 2 heading', () => {
    renderStandings(SINGLE_ELIMINATION, { standings: finalStandings() })

    expect(screen.getByRole('heading', { level: 2 }).textContent.trim()).toBe(
      'pages.tournaments.tabs.standings',
    )
  })

  describe.each([
    [SINGLE_ELIMINATION],
    [PLACEMENT_ELIMINATION],
    [DOUBLE_ELIMINATION],
    [GROUPS_PLAYOFFS],
  ])('%s', (mode) => {
    it('should list the teams with their places, equal places staying equal', () => {
      renderStandings(mode, { standings: finalStandings() })

      expect(headerTexts()).toEqual([
        'pages.tournaments.table.place',
        'pages.tournaments.table.team',
      ])
      expect(tableRows().map(cellTexts)).toEqual([
        ['1', 'Team 1'],
        ['2', 'Team 2'],
        ['3', 'Team 3'],
        ['3', 'Team 4'],
        ['5', 'Team 5'],
        ['5', 'Team 6'],
        ['7', 'Team 7'],
        ['7', 'Team 8'],
      ])
      expect(screen.queryByText(hint)).not.toBeInTheDocument()
    })

    it('should show the hint instead of the table while no team has a place', () => {
      renderStandings(mode, {
        standings: [1, 2, 3, 4].map((teamId) => createStandingRow(teamId)),
      })

      expect(screen.getByText(hint)).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })

    it('should mark the own team and tell it in words', () => {
      renderStandings(mode, { standings: finalStandings(), ownTeamId: 4 })

      expect(
        tableRows().map((row) => row.getAttribute('aria-current')),
      ).toEqual([null, null, null, 'true', null, null, null, null])
      expect(
        within(tableRows()[3]).getByText('pages.tournaments.teams.ownTeam'),
      ).toBeInTheDocument()
    })

    it('should tell a team the list does not know', () => {
      renderStandings(mode, {
        standings: [createStandingRow(99, { place: 1 })],
      })

      expect(cellTexts(tableRows()[0])[1]).toBe(
        'pages.tournaments.match.unknownTeam',
      )
    })
  })

  it('should show the hint when there are no standings at all', () => {
    renderStandings(SINGLE_ELIMINATION, { standings: [] })

    expect(screen.getByText(hint)).toBeInTheDocument()
  })

  it('should show no hint in the compact form while there are no places', () => {
    renderComponent(TournamentStandings, {
      props: {
        compact: true,
        details: createDetails({
          tournament: {
            mode: SINGLE_ELIMINATION,
            status: TournamentStatus.RUNNING,
            settings: toServedTournamentSettings(SINGLE_ELIMINATION, {}),
          },
          teams,
          standings: [],
        }),
      },
    })

    expect(screen.queryByText(hint)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  describe('round robin', () => {
    it('should show the league table once a team has a place', () => {
      renderStandings(ROUND_ROBIN, {
        standings: [
          createStandingRow(2, {
            place: 1,
            played: 1,
            wins: 1,
            scoreFor: 2,
            scoreAgainst: 0,
            points: 3,
          }),
          createStandingRow(1, {
            place: 2,
            played: 1,
            losses: 1,
            scoreFor: 0,
            scoreAgainst: 2,
            points: 0,
          }),
          createStandingRow(3, { points: 0 }),
        ],
      })

      expect(screen.getAllByRole('columnheader')).toHaveLength(9)
      expect(tableRows().map((row) => cellTexts(row).slice(0, 2))).toEqual([
        ['1', 'Team 2'],
        ['2', 'Team 1'],
        ['–', 'Team 3'],
      ])
      expect(screen.queryByText(hint)).not.toBeInTheDocument()
    })

    it('should mark no team as going through', () => {
      renderStandings(ROUND_ROBIN, {
        standings: [createStandingRow(1, { place: 1, points: 3 })],
      })

      expect(
        screen.queryAllByTestId('tournament-table-advancing'),
      ).toHaveLength(0)
    })

    it('should show the hint while no team has a place', () => {
      renderStandings(ROUND_ROBIN, {
        standings: [createStandingRow(1, { points: 0 })],
      })

      expect(screen.getByText(hint)).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })
  })

  describe('swiss', () => {
    it('should show the Swiss table with its tiebreaks once a team has a place', () => {
      renderStandings(SWISS, {
        standings: [
          createStandingRow(2, {
            place: 1,
            played: 1,
            wins: 1,
            points: 1,
            tiebreaks: { buchholz: 0, medianBuchholz: 0, sonnebornBerger: 0 },
          }),
          createStandingRow(1, {
            place: 2,
            played: 1,
            losses: 1,
            points: 0,
            tiebreaks: { buchholz: 1, medianBuchholz: 1, sonnebornBerger: 0 },
          }),
        ],
      })

      expect(headerTexts()).toContain('pages.tournaments.table.buchholz')
      expect(tableRows().map((row) => cellTexts(row).slice(0, 2))).toEqual([
        ['1', 'Team 2'],
        ['2', 'Team 1'],
      ])
    })
  })

  describe.each([[FFA_RANK_POINTS], [FFA_SCORE]])('%s', (mode) => {
    it('should show the leaderboard with a column per round once a team has a place', () => {
      renderStandings(
        mode,
        {
          standings: [
            createStandingRow(2, {
              place: 1,
              points: 8,
              roundValues: [8, null],
            }),
            createStandingRow(1, {
              place: 2,
              points: 5,
              roundValues: [5, null],
            }),
          ],
        },
        { rounds: 2 },
      )

      expect(screen.getAllByRole('columnheader')).toHaveLength(5)
      expect(tableRows().map(cellTexts)).toEqual([
        ['1', 'Team 2', '8', '–', '8'],
        ['2', 'Team 1', '5', '–', '5'],
      ])
    })

    it('should show the hint while no team has a place', () => {
      renderStandings(mode, {
        standings: [
          createStandingRow(1, { points: 0, roundValues: [null, null, null] }),
        ],
      })

      expect(screen.getByText(hint)).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })
  })
})
