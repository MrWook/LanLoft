// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenTournaments from './ScreenTournaments.vue'

const match = (
  matchId: number,
  tournamentName: string,
  teams: [string, string],
  server: string | null = null,
): TournamentMatchSummary => ({
  tournamentId: 7,
  tournamentName,
  matchId,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 1,
  roundCount: 3,
  hasGrandFinal: false,
  status: TournamentMatchStatus.READY,
  server,
  teams: teams.map((name, index) => ({
    teamId: matchId * 10 + index,
    name,
    score: null,
    rank: null,
    isOwn: false,
  })),
})

describe('screen tournaments', () => {
  it('should list the matches with their tournament, teams and server', () => {
    renderComponent(ScreenTournaments, {
      props: {
        matches: [
          match(1, 'CS2 Cup', ['Alpha', 'Bravo'], '10.0.0.5:27015'),
          match(2, 'Quake Cup', ['Charlie', 'Delta']),
        ],
      },
    })

    const entries = screen.getAllByTestId('screen-tournaments-match')
    expect(entries).toHaveLength(2)
    expect(within(entries[0]).getByText('CS2 Cup')).toBeInTheDocument()
    expect(within(entries[0]).getByText('Alpha')).toBeInTheDocument()
    expect(within(entries[0]).getByText('Bravo')).toBeInTheDocument()
    expect(
      within(entries[0]).getByText('pages.screen.server'),
    ).toBeInTheDocument()
    expect(within(entries[1]).getByText('Quake Cup')).toBeInTheDocument()
    expect(
      within(entries[1]).queryByText('pages.screen.server'),
    ).not.toBeInTheDocument()
  })

  it('should show a team that is not known yet as nothing', () => {
    renderComponent(ScreenTournaments, {
      props: {
        matches: [{ ...match(1, 'CS2 Cup', ['Alpha', 'Bravo']), teams: [] }],
      },
    })

    expect(screen.getByText('CS2 Cup')).toBeInTheDocument()
  })
})
