// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  createDetails,
  createStandingRow,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import OverlayStandings from './OverlayStandings.vue'

describe('OverlayStandings', () => {
  it('shows the table of a round robin in the compact form', () => {
    renderComponent(OverlayStandings, {
      props: {
        details: createDetails({
          tournament: {
            mode: TournamentMode.ROUND_ROBIN,
            status: TournamentStatus.RUNNING,
            settings: toServedTournamentSettings(
              TournamentMode.ROUND_ROBIN,
              {},
            ),
          },
          teams: [
            createTeam(1, { name: 'Alpha' }),
            createTeam(2, { name: 'Bravo' }),
          ],
          standings: [
            createStandingRow(1, { place: 1, played: 1, wins: 1, points: 3 }),
            createStandingRow(2, { place: 2, played: 1, losses: 1, points: 0 }),
          ],
        }),
      },
    })

    expect(screen.getByTestId('overlay-standings')).toBeInTheDocument()
    expect(screen.getAllByText('Alpha').length).toBeGreaterThan(0)
    // the compact table is the one without the title of the tab
    expect(
      screen.queryByText('pages.tournaments.tabs.standings'),
    ).not.toBeInTheDocument()
  })

  it('marks no team as the own one of the streaming PC', () => {
    renderComponent(OverlayStandings, {
      props: {
        details: createDetails({
          tournament: {
            mode: TournamentMode.ROUND_ROBIN,
            status: TournamentStatus.RUNNING,
            settings: toServedTournamentSettings(
              TournamentMode.ROUND_ROBIN,
              {},
            ),
          },
          teams: [
            createTeam(1, { name: 'Alpha' }),
            createTeam(2, { name: 'Bravo' }),
          ],
          standings: [
            createStandingRow(1, { place: 1, played: 1, wins: 1, points: 3 }),
            createStandingRow(2, { place: 2, played: 1, losses: 1, points: 0 }),
          ],
          ownTeamId: 2,
        }),
      },
    })

    expect(
      screen.queryByText('pages.tournaments.teams.ownTeam'),
    ).not.toBeInTheDocument()
  })
})
