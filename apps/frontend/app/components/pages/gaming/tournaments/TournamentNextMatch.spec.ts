// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStatus,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentNextMatch from './TournamentNextMatch.vue'

const { PENDING, READY, DISPUTED, DONE } = TournamentMatchStatus

const teams = [1, 2, 3, 4].map((id) => createTeam(id))

// A running tournament in which team 1 is the own team
const detailsOf = (
  overrides: Parameters<typeof createDetails>[0] = {},
): TournamentDetails =>
  createDetails({
    tournament: { status: TournamentStatus.RUNNING },
    teams,
    ownTeamId: 1,
    ...overrides,
  })

const renderBanner = (details: TournamentDetails) =>
  renderComponent(TournamentNextMatch, {
    props: { details },
    global: { mocks: { $t: translateWithParams } },
  })

const banner = () => screen.queryByTestId('tournament-next-match')

describe('TournamentNextMatch', () => {
  it('should show the open match of the own team with its opponent and server', () => {
    renderBanner(
      detailsOf({
        matches: [
          createMatch(10, {
            status: READY,
            server: { id: 3, address: '10.0.0.5:27015' },
            teams: [createMatchTeam(2, 0), createMatchTeam(1, 1)],
          }),
          createMatch(11, {
            status: READY,
            teams: [createMatchTeam(3, 0), createMatchTeam(4, 1)],
          }),
        ],
      }),
    )

    expect(
      screen.getByTestId('tournament-next-match-opponents'),
    ).toHaveTextContent('Team 2')
    const server = screen.getByTestId('tournament-next-match-server')
    expect(server).toHaveTextContent('10.0.0.5:27015')
    expect(within(server).getByTestId('copy-to-clipboard')).toBeVisible()
  })

  it('should emit the match on a click', async () => {
    const match = createMatch(10, {
      status: READY,
      teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
    })
    const view = renderBanner(detailsOf({ matches: [match] }))

    await userEvent.click(screen.getByTestId('tournament-next-match-open'))

    expect(view.emitted('select')).toEqual([[match]])
  })

  it('should prefer a match to play now over a waiting one of an earlier round', async () => {
    const view = renderBanner(
      detailsOf({
        matches: [
          createMatch(10, {
            status: PENDING,
            round: 1,
            teams: [createMatchTeam(1, 0)],
          }),
          createMatch(20, {
            status: DISPUTED,
            round: 2,
            teams: [createMatchTeam(1, 0), createMatchTeam(3, 1)],
          }),
        ],
      }),
    )

    await userEvent.click(screen.getByTestId('tournament-next-match-open'))

    expect(view.emitted('select')).toEqual([
      [expect.objectContaining({ id: 20 })],
    ])
  })

  it('should say that the opponents are not known yet', () => {
    renderBanner(
      detailsOf({
        matches: [
          createMatch(10, { status: PENDING, teams: [createMatchTeam(1, 0)] }),
        ],
      }),
    )

    expect(
      screen.getByTestId('tournament-next-match-opponents'),
    ).toHaveTextContent('pages.tournaments.nextMatch.noOpponent')
    expect(
      screen.queryByTestId('tournament-next-match-server'),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['without an own team', detailsOf({ ownTeamId: null })],
    [
      'once every match of the own team is done',
      detailsOf({
        matches: [
          createMatch(10, {
            status: DONE,
            teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
          }),
        ],
      }),
    ],
    [
      'for a bye',
      detailsOf({
        matches: [
          createMatch(10, {
            status: READY,
            isBye: true,
            teams: [createMatchTeam(1, 0)],
          }),
        ],
      }),
    ],
    [
      'in a tournament that is done',
      detailsOf({
        tournament: { status: TournamentStatus.DONE },
        matches: [
          createMatch(10, {
            status: READY,
            teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
          }),
        ],
      }),
    ],
  ])('should show nothing %s', (_name, details) => {
    renderBanner(details)

    expect(banner()).not.toBeInTheDocument()
  })
})
