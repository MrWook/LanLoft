// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStatus,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createMember,
  createStandingRow,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentNextMatch from './TournamentNextMatch.vue'

const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus
const n = 'pages.tournaments.nextMatch'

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
const todo = () => screen.getByTestId('tournament-next-match-todo')
const button = () => screen.getByTestId('tournament-next-match-open')
const ownEnd = () => screen.queryByTestId('tournament-own-end')

// A match of team 1 against team 2 in the given state
const ownMatch = (
  status: TournamentMatchStatus,
  overrides: Parameters<typeof createMatch>[1] = {},
) =>
  createMatch(10, {
    status,
    teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
    ...overrides,
  })

describe('TournamentNextMatch', () => {
  beforeEach(() => {
    grantPermissions(
      'tournamentUpdateWinner',
      'tournamentConfirmResult',
      'tournamentDisputeResult',
    )
  })

  it.each([
    ['waits for its teams', ownMatch(PENDING), `${n}.pending`, `${n}.open`],
    ['is to be played', ownMatch(READY), `${n}.ready`, `${n}.report`],
    [
      'has a result of another team',
      ownMatch(REPORTED, { reportedByTeamId: 2 }),
      `${n}.answer {"team":"Team 2"}`,
      `${n}.answerButton`,
    ],
    [
      'has the own result',
      ownMatch(REPORTED, { reportedByTeamId: 1 }),
      `${n}.waitingForConfirmation {"teams":"Team 2"}`,
      `${n}.open`,
    ],
    ['is disputed', ownMatch(DISPUTED), `${n}.disputed`, `${n}.open`],
  ])(
    'should say what to do when the match %s',
    (_name, match, line, buttonText) => {
      renderBanner(detailsOf({ matches: [match] }))

      expect(todo()).toHaveTextContent(line)
      expect(button()).toHaveTextContent(buttonText)
    },
  )

  it("should show the opponent captain's seat as a link", () => {
    renderBanner(
      detailsOf({
        teams: [
          teams[0],
          createTeam(2, { captainSeat: { id: 42, label: '7' } }),
        ],
        matches: [ownMatch(READY)],
      }),
    )

    expect(
      within(banner()!).getByRole('link', {
        name: `${n}.captainAt {"seat":"7"}`,
      }),
    ).toHaveAttribute('href', '/general/seating?seat=42')
  })

  it('should name the team on each seat line when several teams are opposed', () => {
    renderBanner(
      detailsOf({
        teams: [
          teams[0],
          createTeam(2, { name: 'Bravo', captainSeat: { id: 42, label: '7' } }),
          createTeam(3, {
            name: 'Charlie',
            captainSeat: { id: 43, label: '8' },
          }),
        ],
        matches: [
          ownMatch(READY, {
            teams: [
              createMatchTeam(1, 0),
              createMatchTeam(2, 1),
              createMatchTeam(3, 2),
            ],
          }),
        ],
      }),
    )

    expect(
      within(banner()!)
        .getAllByTestId('tournament-next-match-seat')
        .map((line) => line.textContent.trim()),
    ).toEqual([
      `${n}.teamCaptainAt {"team":"Bravo","seat":"7"}`,
      `${n}.teamCaptainAt {"team":"Charlie","seat":"8"}`,
    ])
  })

  it('should show no seat line without a label', () => {
    renderBanner(detailsOf({ matches: [ownMatch(READY)] }))

    expect(within(banner()!).queryByRole('link')).not.toBeInTheDocument()
  })

  it('should leave the confirmation of guests to an admin', () => {
    const guests = createTeam(2, {
      members: [
        createMember(20, { userId: null, isGuest: true, isCaptain: true }),
      ],
    })
    renderBanner(
      detailsOf({
        teams: [teams[0], guests],
        matches: [ownMatch(REPORTED, { reportedByTeamId: 1 })],
      }),
    )

    expect(todo()).toHaveTextContent(`${n}.waitingForAdmin`)
  })

  it('should only open the match for a user who may not answer it', () => {
    grantPermissions()
    renderBanner(
      detailsOf({
        matches: [ownMatch(REPORTED, { reportedByTeamId: 2 })],
      }),
    )

    expect(button()).toHaveTextContent(`${n}.open`)
  })

  it('should tell the own team that it has no open match while the tournament runs', () => {
    renderBanner(detailsOf({ matches: [ownMatch(DONE)] }))

    expect(banner()).not.toBeInTheDocument()
    expect(ownEnd()).toHaveTextContent(`${n}.noOpenMatch`)
  })

  it('should name the place of the own team once the tournament is done', () => {
    renderBanner(
      detailsOf({
        tournament: { status: TournamentStatus.DONE },
        matches: [ownMatch(DONE)],
        standings: [
          createStandingRow(2, { place: 1 }),
          createStandingRow(1, { place: 2 }),
        ],
      }),
    )

    expect(ownEnd()).toHaveTextContent(`${n}.finished {"place":2}`)
  })

  it.each([
    [
      'without an own team',
      detailsOf({ ownTeamId: null, matches: [ownMatch(DONE)] }),
    ],
    ['before the own team has a match', detailsOf()],
    [
      'when the tournament is done without a place of the own team',
      detailsOf({
        tournament: { status: TournamentStatus.DONE },
        standings: [createStandingRow(1)],
      }),
    ],
  ])('should say nothing of the end %s', (_name, details) => {
    renderBanner(details)

    expect(ownEnd()).not.toBeInTheDocument()
  })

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
