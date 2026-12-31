// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import {
  type TournamentSettings,
  toServedTournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createMember,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import DialogTournamentMatch from './DialogTournamentMatch.vue'

const { tournamentApi, apiListServers } = vi.hoisted(() => ({
  tournamentApi: {
    apiReport: vi.fn(),
    apiSetResult: vi.fn(),
    apiConfirm: vi.fn(),
    apiDispute: vi.fn(),
    apiSetServer: vi.fn(),
    apiSetStreamMatch: vi.fn(),
  },
  apiListServers: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/gaming/useTournaments', async (importOriginal) => {
  const { default: useTournaments } =
    await importOriginal<
      typeof import('~/composables/pages/gaming/useTournaments')
    >()
  return { default: () => ({ ...useTournaments(), ...tournamentApi }) }
})
vi.mock('~/composables/pages/gaming/useGameServers', () => ({
  default: () => ({ apiList: apiListServers }),
}))
const api = { ...tournamentApi, apiListServers }

const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus
const { SINGLE_ELIMINATION, ROUND_ROBIN, GROUPS_PLAYOFFS, SWISS } =
  TournamentMode

const t = 'pages.tournaments.match'
const validation = `${t}.validation`
const REPORT = 'tournamentUpdateWinner'
const CONFIRM = 'tournamentConfirmResult'
const DISPUTE = 'tournamentDisputeResult'
const SET_RESULT = 'tournamentSetResult'
const SET_SERVER = 'tournamentMatchServer'
const STREAM_MATCH = 'tournamentStreamMatch'

const alpha = createTeam(1, { name: 'Alpha' })
const bravo = createTeam(2, { name: 'Bravo' })
const charlie = createTeam(3, { name: 'Charlie' })
const delta = createTeam(4, { name: 'Delta' })
const guests = createTeam(5, {
  name: 'Guests',
  members: [
    createMember(50, { userId: null, isGuest: true, isCaptain: true }),
    createMember(51, { userId: null, isGuest: true }),
  ],
})
const mixed = createTeam(6, {
  name: 'Mixed',
  members: [
    createMember(60, { isCaptain: true }),
    createMember(61, { userId: null, isGuest: true }),
  ],
})
const allTeams = [alpha, bravo, charlie, delta, guests, mixed]

const server = (id: number, ip: string, port: string, gameName: string) =>
  ({
    id,
    gamedigId: 'game',
    ip,
    port,
    customServer: false,
    gameName,
    info: {
      online: false,
      map: null,
      maxPlayers: null,
      serverName: null,
      socketAddress: `${ip}:${port}`,
      players: [],
      bots: [],
      agentOffline: false,
    },
  }) satisfies ListGameServerEntry
const servers = [
  server(1, '10.0.0.5', '27015', 'Counter-Strike 2'),
  server(2, '10.0.0.6', '27016', 'Minecraft'),
]

// A 1v1 match of Alpha (slot 0) and Bravo (slot 1) with the scores given
const versus = (
  status: TournamentMatchStatus,
  scores: [number, number] | null = null,
  overrides: Partial<TournamentDetailsMatch> = {},
) =>
  createMatch(5, {
    status,
    teams: [
      createMatchTeam(1, 0, {
        score: scores?.[0] ?? null,
        rank: scores ? (scores[0] >= scores[1] ? 1 : 2) : null,
      }),
      createMatchTeam(2, 1, {
        score: scores?.[1] ?? null,
        rank: scores ? (scores[1] >= scores[0] ? 1 : 2) : null,
      }),
    ],
    ...overrides,
  })

// The result of versus(…, [16, 12]) as the dialog shows it, which an answer and an admin's result send along
const reportedResult = [
  { teamId: 1, score: 16, rank: 1 },
  { teamId: 2, score: 12, rank: 2 },
]

interface DetailsOptions {
  mode?: TournamentMode
  settings?: TournamentSettings
  ownTeamId?: number | null
  matches?: TournamentDetailsMatch[]
  teams?: TournamentDetails['teams']
  streamMatchId?: number | null
}

const detailsOf = (
  match: TournamentDetailsMatch,
  {
    mode,
    settings,
    ownTeamId = null,
    matches,
    teams,
    streamMatchId = null,
  }: DetailsOptions = {},
): TournamentDetails =>
  createDetails({
    tournament: {
      mode: mode ?? SINGLE_ELIMINATION,
      settings: toServedTournamentSettings(
        mode ?? SINGLE_ELIMINATION,
        settings ?? {},
      ),
    },
    teams: teams ?? allTeams,
    matches: matches ?? [match],
    ownTeamId,
    streamMatchId,
  })

const renderDialog = async (
  match: TournamentDetailsMatch | null,
  options: DetailsOptions = {},
  modelValue = true,
) => {
  const view = renderComponent(DialogTournamentMatch, {
    props: {
      modelValue,
      details: detailsOf(match ?? createMatch(99), options),
      match,
    },
    global: { mocks: { $t: translateWithParams } },
  })
  await flushPromises()
  return view
}

const named = (key: string, name: string) =>
  `${t}.${key} ${JSON.stringify({ name })}`
const getScore = (team: string) => screen.getByLabelText(named('scoreOf', team))
const queryScores = () => screen.queryAllByLabelText(/match\.scoreOf/)
const getRank = (team: string) =>
  screen.getByRole('combobox', { name: named('rankOf', team) })
const queryRanks = () => screen.queryAllByRole('combobox', { name: /rankOf/ })
const getButton = (name: string) => screen.getByRole('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
// without the submit button of the form, which has no text
const buttonNames = () =>
  screen
    .getAllByRole('button')
    .map((button) => button.textContent.trim())
    .filter(Boolean)
const text = (key: string) => screen.queryByText(`${t}.${key}`)
const getProblem = () => screen.getByTestId('match-dialog-problem')

// What a row of the teams says: the name, the place and the score
const rows = () =>
  screen.getAllByTestId('match-dialog-team').map((row) =>
    Array.from(row.children)
      .map((part) => part.textContent.trim())
      .filter(Boolean)
      .join(' '),
  )

const enterScores = async (...scores: [string, string][]) => {
  for (const [team, value] of scores) {
    await userEvent.clear(getScore(team))
    if (value) {
      await userEvent.type(getScore(team), value)
    }
  }
}
const pickRank = async (team: string, rank: number) => {
  await userEvent.click(getRank(team))
  await userEvent.click(
    await screen.findByRole('option', { name: String(rank) }),
  )
}
const submit = async (key: string) => {
  await userEvent.click(getButton(`${t}.${key}`))
  await flushPromises()
}

// The match of four teams that rank each other
const fourWay = (status: TournamentMatchStatus = READY) =>
  createMatch(5, {
    status,
    teams: [1, 2, 3, 4].map((teamId, slot) => createMatchTeam(teamId, slot)),
  })
const fourWayOptions: DetailsOptions = {
  settings: { matchSize: 4 },
}

describe('DialogTournamentMatch', () => {
  beforeEach(() => {
    api.apiReport.mockResolvedValue(true)
    api.apiSetServer.mockResolvedValue(true)
    api.apiSetStreamMatch.mockResolvedValue(true)
    for (const request of [api.apiSetResult, api.apiConfirm, api.apiDispute]) {
      request.mockResolvedValue('saved')
    }
    api.apiListServers.mockResolvedValue(servers)
  })

  describe('showing the match', () => {
    it('should name the round and the status and list the teams with their scores', async () => {
      const semiFinal = versus(DONE, [16, 12], { id: 5, round: 1 })
      const final = createMatch(6, { round: 2 })
      await renderDialog(semiFinal, { matches: [semiFinal, final] })

      expect(
        screen.getByText('pages.tournaments.stages.semiFinal'),
      ).toBeInTheDocument()
      expect(screen.queryByText(`${t}.header`)).not.toBeInTheDocument()
      expect(screen.getByTestId('match-dialog-status')).toHaveTextContent(
        'pages.tournaments.matchStatuses.done',
      )
      expect(rows()).toEqual(['Alpha 16', 'Bravo 12'])
    })

    it('should show the place of a team in a match of more than two', async () => {
      const match = fourWay(DONE)
      match.teams[0] = createMatchTeam(1, 0, { rank: 2 })
      match.teams[1] = createMatchTeam(2, 1, { rank: 1 })
      match.teams[2] = createMatchTeam(3, 2, { rank: 3, score: 7 })
      match.teams[3] = createMatchTeam(4, 3, { rank: 4 })
      await renderDialog(match, fourWayOptions)

      expect(rows()).toEqual([
        'Alpha 2.',
        'Bravo 1.',
        'Charlie 3. 7',
        'Delta 4.',
      ])
    })

    it('should list the teams in the order of their slots', async () => {
      const match = createMatch(5, {
        status: DONE,
        teams: [createMatchTeam(2, 1), createMatchTeam(1, 0)],
      })
      await renderDialog(match)

      expect(rows()).toEqual(['Alpha', 'Bravo'])
    })

    it('should show the seat per team', async () => {
      const match = createMatch(5, {
        status: READY,
        teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
      })
      await renderDialog(match, {
        teams: [
          createTeam(1, {
            name: 'Alpha',
            captainSeat: { id: 42, label: 'A1' },
          }),
          createTeam(2, { name: 'Bravo' }),
        ],
      })

      const [first, second] = screen.getAllByTestId('match-dialog-team')
      expect(within(first).getByRole('link')).toHaveAttribute(
        'href',
        '/general/seating?seat=42',
      )
      expect(within(first).getByRole('link')).toHaveTextContent(
        `${t}.captainAt {"seat":"A1"}`,
      )
      expect(within(second).queryByRole('link')).not.toBeInTheDocument()
    })

    it('should tell a team that is not in the list', async () => {
      const match = createMatch(5, {
        status: DONE,
        teams: [createMatchTeam(1, 0), createMatchTeam(404, 1)],
      })
      await renderDialog(match)

      expect(screen.getAllByTestId('match-dialog-team')[1]).toHaveTextContent(
        `${t}.unknownTeam`,
      )
    })

    it('should name an unknown team the same way in the labels of the form and in who reported', async () => {
      grantPermissions(SET_RESULT)
      const match = createMatch(5, {
        status: REPORTED,
        reportedByTeamId: 404,
        teams: [
          createMatchTeam(1, 0, { score: 3 }),
          createMatchTeam(404, 1, { score: 1 }),
        ],
      })
      await renderDialog(match)

      expect(
        screen.getByLabelText(named('scoreOf', `${t}.unknownTeam`)),
      ).toBeInTheDocument()
      expect(
        screen.getByText(named('reportedBy', `${t}.unknownTeam`)),
      ).toBeInTheDocument()
    })

    it('should show nothing but the way out to someone who may not do anything', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1 })

      expect(buttonNames()).toEqual(['form.close'])
      expect(queryScores()).toHaveLength(0)
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    })

    it('should show the address of the server with a button to copy it', async () => {
      await renderDialog(
        versus(READY, null, { server: { id: 1, address: '10.0.0.5:27015' } }),
      )

      expect(screen.getByTestId('match-dialog-address')).toHaveTextContent(
        '10.0.0.5:27015',
      )
      expect(screen.getByTestId('copy-to-clipboard')).toBeInTheDocument()
      expect(text('noServer')).not.toBeInTheDocument()
    })

    it('should say that the match has no server yet', async () => {
      await renderDialog(versus(READY))

      expect(text('noServer')).toBeInTheDocument()
      expect(
        screen.queryByTestId('match-dialog-address'),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('copy-to-clipboard')).not.toBeInTheDocument()
    })

    it('should name who reported the result', async () => {
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 2 }))

      expect(screen.getByText(named('reportedBy', 'Bravo'))).toBeInTheDocument()
    })

    it('should show a bye with its team and no form, even to an admin who plays in it', async () => {
      grantPermissions(REPORT, CONFIRM, DISPUTE, SET_RESULT, SET_SERVER)
      const bye = createMatch(5, {
        status: DONE,
        isBye: true,
        teams: [createMatchTeam(1, 0, { rank: 1 })],
      })
      await renderDialog(bye, { ownTeamId: 1 })

      expect(text('bye')).toBeInTheDocument()
      expect(screen.getAllByTestId('match-dialog-team')).toHaveLength(1)
      expect(buttonNames()).toEqual(['form.close'])
      expect(queryScores()).toHaveLength(0)
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      expect(api.apiListServers).not.toHaveBeenCalled()
    })

    it('should wait for the teams of a match that is pending, for everyone', async () => {
      grantPermissions(REPORT, CONFIRM, DISPUTE, SET_RESULT)
      const pending = createMatch(5, {
        status: PENDING,
        teams: [createMatchTeam(1, 0)],
      })
      await renderDialog(pending, { ownTeamId: 1 })

      expect(text('pendingHint')).toBeInTheDocument()
      expect(screen.getAllByTestId('match-dialog-team')).toHaveLength(1)
      expect(queryScores()).toHaveLength(0)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
      expect(queryButton(`${t}.setResult`)).not.toBeInTheDocument()
    })

    it('should not show a match that is not asked for', async () => {
      await renderDialog(versus(READY), {}, false)

      expect(screen.queryByText(`${t}.header`)).not.toBeInTheDocument()
    })
  })

  describe('reporting as a member', () => {
    beforeEach(() => {
      grantPermissions(REPORT)
    })

    it('should report the scores of a match that is ready, then tell the page and close', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 1 })
      expect(text('scoreHint')).toBeInTheDocument()
      expect(getScore('Alpha')).toHaveValue(null)
      expect(queryRanks()).toHaveLength(0)

      await enterScores(['Alpha', '16'], ['Bravo', '12'])
      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: 16, rank: null },
        { teamId: 2, score: 12, rank: null },
      ])
      expect(api.apiSetResult).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should report with the other team as the own one just as well', async () => {
      await renderDialog(versus(READY), { ownTeamId: 2 })

      await enterScores(['Alpha', '3'], ['Bravo', '5'])
      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: 3, rank: null },
        { teamId: 2, score: 5, rank: null },
      ])
    })

    it('should stay open with the scores when reporting fails', async () => {
      api.apiReport.mockResolvedValue(null)
      const view = await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '16'], ['Bravo', '12'])

      await submit('report')

      expect(api.apiReport).toHaveBeenCalledOnce()
      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getScore('Alpha')).toHaveValue(16)
      expect(
        screen.queryByTestId('match-dialog-problem'),
      ).not.toBeInTheDocument()
    })

    it('should ask for the score of every team', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '16'])

      await submit('report')

      expect(getProblem()).toHaveTextContent(`${validation}.required`)
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should say why a score is refused', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '-1'], ['Bravo', '3'])

      await submit('report')

      expect(getProblem()).toHaveTextContent(
        `${validation}.range ${JSON.stringify({ min: 0, max: TOURNAMENT_SCORE_LIMIT })}`,
      )
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should drop the message once the scores are right', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1 })
      await submit('report')
      expect(getProblem()).toBeInTheDocument()

      await enterScores(['Alpha', '2'], ['Bravo', '1'])

      expect(
        screen.queryByTestId('match-dialog-problem'),
      ).not.toBeInTheDocument()
    })

    it('should refuse a draw in single elimination', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '10'], ['Bravo', '10'])

      await submit('report')

      expect(getProblem()).toHaveTextContent(`${validation}.noDraw`)
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should allow a draw in round robin', async () => {
      await renderDialog(versus(READY), { ownTeamId: 1, mode: ROUND_ROBIN })
      await enterScores(['Alpha', '10'], ['Bravo', '10'])

      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: 10, rank: null },
        { teamId: 2, score: 10, rank: null },
      ])
    })

    it('offers a draw in a swiss match', async () => {
      await renderDialog(
        versus(READY, null, { stage: TournamentMatchStage.ROUND }),
        {
          ownTeamId: 1,
          mode: SWISS,
        },
      )
      await enterScores(['Alpha', '1'], ['Bravo', '1'])

      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: 1, rank: null },
        { teamId: 2, score: 1, rank: null },
      ])
    })

    it('offers no draw in the top cut', async () => {
      // The top cut of a Swiss tournament sends a team on, as does a single elimination
      await renderDialog(
        versus(READY, null, { stage: TournamentMatchStage.PLAYOFFS }),
        { ownTeamId: 1, mode: SWISS },
      )
      await enterScores(['Alpha', '1'], ['Bravo', '1'])

      await submit('report')

      expect(getProblem()).toHaveTextContent(`${validation}.noDraw`)
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should allow a draw in the group stage of groups and playoffs, not in the playoffs', async () => {
      const group = versus(READY, null, {
        stage: TournamentMatchStage.GROUP,
        group: 1,
      })
      const view = await renderDialog(group, {
        ownTeamId: 1,
        mode: GROUPS_PLAYOFFS,
      })
      await enterScores(['Alpha', '2'], ['Bravo', '2'])
      await submit('report')
      expect(api.apiReport).toHaveBeenCalledOnce()

      await view.rerender({
        match: versus(READY, null, { stage: TournamentMatchStage.PLAYOFFS }),
        modelValue: false,
      })
      await view.rerender({ modelValue: true })
      await enterScores(['Alpha', '2'], ['Bravo', '2'])
      await submit('report')

      expect(getProblem()).toHaveTextContent(`${validation}.noDraw`)
      expect(api.apiReport).toHaveBeenCalledOnce()
    })

    it('should not offer the form to someone who is not allowed to report', async () => {
      grantPermissions(CONFIRM)
      await renderDialog(versus(READY), { ownTeamId: 1 })

      expect(queryScores()).toHaveLength(0)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
    })

    it('should not offer the form to someone whose team is not in the match', async () => {
      await renderDialog(versus(READY), { ownTeamId: 3 })

      expect(queryScores()).toHaveLength(0)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
    })

    it('should not offer the form to someone who is in no team', async () => {
      await renderDialog(versus(READY), { ownTeamId: null })

      expect(queryScores()).toHaveLength(0)
    })

    it('should let the team that reported correct its report, with the report filled in', async () => {
      const view = await renderDialog(
        versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        { ownTeamId: 1 },
      )

      expect(getScore('Alpha')).toHaveValue(16)
      expect(getScore('Bravo')).toHaveValue(12)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
      expect(text('waitingForConfirmation')).toBeInTheDocument()
      expect(text('guestsHint')).not.toBeInTheDocument()

      await enterScores(['Bravo', '14'])
      await submit('correctReport')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: 16, rank: null },
        { teamId: 2, score: 14, rank: null },
      ])
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should say that an admin confirms when the teams that could are guests', async () => {
      const match = createMatch(5, {
        status: REPORTED,
        reportedByTeamId: 1,
        teams: [
          createMatchTeam(1, 0, { score: 3, rank: 1 }),
          createMatchTeam(5, 1, { score: 1, rank: 2 }),
        ],
      })
      await renderDialog(match, { ownTeamId: 1 })

      expect(text('guestsHint')).toBeInTheDocument()
      expect(text('waitingForConfirmation')).not.toBeInTheDocument()
    })

    it('should wait for the confirmation of a team that has a user among its members', async () => {
      const match = createMatch(5, {
        status: REPORTED,
        reportedByTeamId: 1,
        teams: [
          createMatchTeam(1, 0, { score: 3, rank: 1 }),
          createMatchTeam(6, 1, { score: 1, rank: 2 }),
        ],
      })
      await renderDialog(match, { ownTeamId: 1 })

      expect(text('waitingForConfirmation')).toBeInTheDocument()
      expect(text('guestsHint')).not.toBeInTheDocument()
    })

    it('should not let the other team report over a report', async () => {
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 1 }), {
        ownTeamId: 2,
      })

      expect(queryScores()).toHaveLength(0)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
      expect(queryButton(`${t}.correctReport`)).not.toBeInTheDocument()
    })

    it.each([DISPUTED, DONE])(
      'should not offer to report a match that is %s',
      async (status) => {
        await renderDialog(versus(status, [16, 12], { reportedByTeamId: 1 }), {
          ownTeamId: 1,
        })

        expect(queryScores()).toHaveLength(0)
        expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
        expect(queryButton(`${t}.correctReport`)).not.toBeInTheDocument()
      },
    )

    it('should ask for the scores again once the dialog is opened the next time', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '16'])
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true })

      expect(getScore('Alpha')).toHaveValue(null)
    })
  })

  describe('confirming and disputing as a member of another team', () => {
    beforeEach(() => {
      grantPermissions(CONFIRM, DISPUTE)
    })

    const reportedByAlpha = () =>
      versus(REPORTED, [16, 12], { reportedByTeamId: 1 })

    it('should show the reported result with the two buttons and no form', async () => {
      await renderDialog(reportedByAlpha(), { ownTeamId: 2 })

      expect(rows()).toEqual(['Alpha 16', 'Bravo 12'])
      expect(getButton(`${t}.confirm`)).toBeInTheDocument()
      expect(getButton(`${t}.dispute`)).toBeInTheDocument()
      expect(queryScores()).toHaveLength(0)
      expect(text('waitingForConfirmation')).not.toBeInTheDocument()
    })

    it('should confirm, then tell the page and close', async () => {
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })

      await userEvent.click(getButton(`${t}.confirm`))
      await flushPromises()

      expect(api.apiConfirm).toHaveBeenCalledExactlyOnceWith(7, 5, {
        teams: reportedResult,
      })
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should stay open when confirming fails', async () => {
      api.apiConfirm.mockResolvedValue('failed')
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })

      await userEvent.click(getButton(`${t}.confirm`))
      await flushPromises()

      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should tell the page and close when the report changed before the confirmation', async () => {
      api.apiConfirm.mockResolvedValue('matchChanged')
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })

      await userEvent.click(getButton(`${t}.confirm`))
      await flushPromises()

      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should ask before it disputes, then tell the page and close', async () => {
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })

      await userEvent.click(getButton(`${t}.dispute`))

      expect(
        await screen.findByText(`${t}.disputeDialog.text`),
      ).toBeInTheDocument()
      expect(api.apiDispute).not.toHaveBeenCalled()

      await userEvent.click(getButton(`${t}.disputeDialog.confirm`))
      await flushPromises()

      expect(api.apiDispute).toHaveBeenCalledExactlyOnceWith(7, 5, {
        teams: reportedResult,
      })
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should not dispute when the question is cancelled', async () => {
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })
      await userEvent.click(getButton(`${t}.dispute`))
      await screen.findByText(`${t}.disputeDialog.text`)

      await userEvent.click(getButton('form.cancel'))
      await flushPromises()

      expect(api.apiDispute).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should stay open when disputing fails', async () => {
      api.apiDispute.mockResolvedValue('failed')
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })
      await userEvent.click(getButton(`${t}.dispute`))
      await userEvent.click(
        await screen.findByRole('button', {
          name: `${t}.disputeDialog.confirm`,
        }),
      )
      await flushPromises()

      expect(api.apiDispute).toHaveBeenCalledOnce()
      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should follow the permission of each button', async () => {
      grantPermissions(CONFIRM)
      const view = await renderDialog(reportedByAlpha(), { ownTeamId: 2 })
      expect(getButton(`${t}.confirm`)).toBeInTheDocument()
      expect(queryButton(`${t}.dispute`)).not.toBeInTheDocument()
      view.unmount()

      grantPermissions(DISPUTE)
      await renderDialog(reportedByAlpha(), { ownTeamId: 2 })
      expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()
      expect(getButton(`${t}.dispute`)).toBeInTheDocument()
    })

    it('should not let the team that reported confirm its own report', async () => {
      await renderDialog(reportedByAlpha(), { ownTeamId: 1 })

      expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()
      expect(queryButton(`${t}.dispute`)).not.toBeInTheDocument()
    })

    it('should not offer it to a team that is not in the match', async () => {
      await renderDialog(reportedByAlpha(), { ownTeamId: 3 })

      expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()
      expect(queryButton(`${t}.dispute`)).not.toBeInTheDocument()
    })

    it('should not offer it to someone who is in no team', async () => {
      await renderDialog(reportedByAlpha(), { ownTeamId: null })

      expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()
    })

    it.each([READY, DISPUTED, DONE])(
      'should not offer it for a match that is %s',
      async (status) => {
        await renderDialog(versus(status, [16, 12], { reportedByTeamId: 1 }), {
          ownTeamId: 2,
        })

        expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()
        expect(queryButton(`${t}.dispute`)).not.toBeInTheDocument()
      },
    )

    it('should tell everyone else that a disputed result is up to an admin', async () => {
      await renderDialog(versus(DISPUTED, [16, 12], { reportedByTeamId: 1 }), {
        ownTeamId: 2,
      })

      expect(text('disputedHint')).toBeInTheDocument()
      expect(text('decideHint')).not.toBeInTheDocument()
    })
  })

  describe('entering the result as an admin', () => {
    beforeEach(() => {
      grantPermissions(SET_RESULT)
    })

    it('should fill in the reported scores and enter the result with the route of the admins', async () => {
      const view = await renderDialog(
        versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
      )
      expect(getScore('Alpha')).toHaveValue(16)
      expect(getScore('Bravo')).toHaveValue(12)

      await enterScores(['Bravo', '17'])
      await submit('setResult')

      expect(api.apiSetResult).toHaveBeenCalledExactlyOnceWith(
        7,
        5,
        [
          { teamId: 1, score: 16, rank: null },
          { teamId: 2, score: 17, rank: null },
        ],
        { status: REPORTED, teams: reportedResult },
      )
      expect(api.apiReport).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should stay open when entering the result fails', async () => {
      api.apiSetResult.mockResolvedValue('failed')
      const view = await renderDialog(versus(READY))
      await enterScores(['Alpha', '2'], ['Bravo', '1'])

      await submit('setResult')

      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should tell the page and close when the match changed meanwhile', async () => {
      api.apiSetResult.mockResolvedValue('matchChanged')
      const view = await renderDialog(versus(READY))
      await enterScores(['Alpha', '2'], ['Bravo', '1'])

      await submit('setResult')

      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it.each([READY, REPORTED, DISPUTED, DONE])(
      'should offer the form for a match that is %s',
      async (status) => {
        await renderDialog(versus(status, [16, 12], { reportedByTeamId: 1 }))

        expect(getButton(`${t}.setResult`)).toBeInTheDocument()
        expect(queryScores()).toHaveLength(2)
      },
    )

    it('should correct a match that is done', async () => {
      await renderDialog(versus(DONE, [16, 12]))
      expect(getScore('Alpha')).toHaveValue(16)

      await enterScores(['Alpha', '10'], ['Bravo', '12'])
      await submit('setResult')

      expect(api.apiSetResult).toHaveBeenCalledExactlyOnceWith(
        7,
        5,
        [
          { teamId: 1, score: 10, rank: null },
          { teamId: 2, score: 12, rank: null },
        ],
        { status: DONE, teams: reportedResult },
      )
    })

    it('should not offer the form for a match that has to wait for its teams', async () => {
      await renderDialog(createMatch(5, { status: PENDING }))

      expect(queryButton(`${t}.setResult`)).not.toBeInTheDocument()
      expect(text('pendingHint')).toBeInTheDocument()
    })

    it('should ask for the same values as the report', async () => {
      await renderDialog(versus(READY))
      await enterScores(['Alpha', '2'], ['Bravo', '2'])

      await submit('setResult')

      expect(getProblem()).toHaveTextContent(`${validation}.noDraw`)
      expect(api.apiSetResult).not.toHaveBeenCalled()
    })

    it('should tell an admin to decide on a disputed result', async () => {
      await renderDialog(versus(DISPUTED, [16, 12], { reportedByTeamId: 1 }))

      expect(text('decideHint')).toBeInTheDocument()
      expect(text('disputedHint')).not.toBeInTheDocument()
    })

    it('should say that the admin confirms a report the guests of the match can not', async () => {
      const match = createMatch(5, {
        status: REPORTED,
        reportedByTeamId: 1,
        teams: [
          createMatchTeam(1, 0, { score: 3, rank: 1 }),
          createMatchTeam(5, 1, { score: 1, rank: 2 }),
        ],
      })
      await renderDialog(match)

      expect(text('guestsHint')).toBeInTheDocument()
    })

    it('should not say it when the other team has a user to confirm', async () => {
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 1 }))

      expect(text('guestsHint')).not.toBeInTheDocument()
    })

    it('should name each team above its fields, which keep a short label and the name for a screen reader', async () => {
      grantPermissions(SET_RESULT)
      await renderDialog(versus(READY))

      const form = screen.getByTestId('match-dialog-form')
      expect(within(form).getByText('Alpha')).toBeInTheDocument()
      expect(within(form).getByText('Bravo')).toBeInTheDocument()
      // Vuetify draws every label twice, the resting and the floating one
      expect(within(form).getAllByText(`${t}.score`)).toHaveLength(4)
      expect(
        screen.getByRole('spinbutton', { name: named('scoreOf', 'Alpha') }),
      ).toBeInTheDocument()
    })

    it('should show one form to an admin who plays in the match, with the admin as the one who enters', async () => {
      grantPermissions(REPORT, SET_RESULT)
      await renderDialog(versus(READY), { ownTeamId: 1 })

      expect(queryScores()).toHaveLength(2)
      expect(queryButton(`${t}.report`)).not.toBeInTheDocument()
      expect(queryButton(`${t}.correctReport`)).not.toBeInTheDocument()

      await enterScores(['Alpha', '2'], ['Bravo', '1'])
      await submit('setResult')

      expect(api.apiSetResult).toHaveBeenCalledOnce()
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should let an admin who plays in the other team answer the report first, the own result behind a button', async () => {
      grantPermissions(SET_RESULT, CONFIRM, DISPUTE)
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 1 }), {
        ownTeamId: 2,
      })

      expect(getButton(`${t}.confirm`)).toBeEnabled()
      expect(getButton(`${t}.dispute`)).toBeEnabled()
      expect(queryButton(`${t}.setResult`)).not.toBeInTheDocument()
      expect(queryScores()).toHaveLength(0)
      expect(rows()).toEqual(['Alpha 16', 'Bravo 12'])

      await userEvent.click(screen.getByTestId('match-dialog-correct'))

      expect(queryScores()).toHaveLength(2)
      expect(getButton(`${t}.setResult`)).toBeInTheDocument()
      expect(
        screen.queryByTestId('match-dialog-correct'),
      ).not.toBeInTheDocument()
    })

    it('should also confirm and dispute for an admin who plays in the other team, right below the report', async () => {
      grantPermissions(SET_RESULT, CONFIRM, DISPUTE)
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 1 }), {
        ownTeamId: 2,
      })
      await userEvent.click(screen.getByTestId('match-dialog-correct'))

      expect(getButton(`${t}.setResult`)).toBeInTheDocument()
      expect(getButton(`${t}.confirm`)).toBeEnabled()
      expect(getButton(`${t}.dispute`)).toBeInTheDocument()
      // the buttons answer the report, the form below enters a result of the admin's own
      const reportedBy = screen.getByTestId('match-dialog-reported-by')
      const form = screen.getByTestId('match-dialog-form')
      for (const button of [
        getButton(`${t}.confirm`),
        getButton(`${t}.dispute`),
      ]) {
        expect(
          reportedBy.compareDocumentPosition(button) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(
          button.compareDocumentPosition(form) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }
      expect(text('confirmTouchedHint')).not.toBeInTheDocument()
    })

    it('should not confirm the report once the admin typed a result, which the save button saves', async () => {
      grantPermissions(SET_RESULT, CONFIRM, DISPUTE)
      await renderDialog(versus(REPORTED, [16, 12], { reportedByTeamId: 1 }), {
        ownTeamId: 2,
      })
      await userEvent.click(screen.getByTestId('match-dialog-correct'))

      await enterScores(['Bravo', '17'])

      expect(getButton(`${t}.confirm`)).toBeDisabled()
      expect(getButton(`${t}.dispute`)).toBeEnabled()
      expect(screen.getByTestId('match-dialog-confirm-hint')).toHaveTextContent(
        `${t}.confirmTouchedHint ${JSON.stringify({ button: `${t}.setResult` })}`,
      )
      await submit('setResult')
      expect(api.apiSetResult).toHaveBeenCalledExactlyOnceWith(
        7,
        5,
        [
          { teamId: 1, score: 16, rank: null },
          { teamId: 2, score: 17, rank: null },
        ],
        { status: REPORTED, teams: reportedResult },
      )
      expect(api.apiConfirm).not.toHaveBeenCalled()
    })

    it('should keep the typed result and its save button when the report of the other team arrives meanwhile', async () => {
      grantPermissions(SET_RESULT, CONFIRM, DISPUTE)
      const view = await renderDialog(versus(READY), { ownTeamId: 2 })
      await enterScores(['Alpha', '9'], ['Bravo', '17'])

      await view.rerender({
        match: versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
      })

      expect(getScore('Alpha')).toHaveValue(9)
      expect(getScore('Bravo')).toHaveValue(17)
      expect(getButton(`${t}.setResult`)).toBeInTheDocument()
      expect(getButton(`${t}.confirm`)).toBeDisabled()
      expect(
        screen.queryByTestId('match-dialog-correct'),
      ).not.toBeInTheDocument()
    })

    it('should let the admin confirm again after reopening the dialog', async () => {
      grantPermissions(SET_RESULT, CONFIRM, DISPUTE)
      const view = await renderDialog(
        versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        { ownTeamId: 2 },
      )
      await userEvent.click(screen.getByTestId('match-dialog-correct'))
      await enterScores(['Bravo', '17'])
      expect(getButton(`${t}.confirm`)).toBeDisabled()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getButton(`${t}.confirm`)).toBeEnabled()
      expect(queryScores()).toHaveLength(0)
      expect(
        screen.queryByTestId('match-dialog-confirm-hint'),
      ).not.toBeInTheDocument()
      await userEvent.click(getButton(`${t}.confirm`))
      await flushPromises()
      expect(api.apiConfirm).toHaveBeenCalledExactlyOnceWith(7, 5, {
        teams: reportedResult,
      })
    })
  })

  describe('the kinds of results', () => {
    beforeEach(() => {
      grantPermissions(REPORT)
    })

    it('should rank the teams of a match of four and take an optional score', async () => {
      const view = await renderDialog(fourWay(), {
        ...fourWayOptions,
        ownTeamId: 1,
      })

      expect(text('rankHint')).toBeInTheDocument()
      expect(queryRanks()).toHaveLength(4)
      expect(queryScores()).toHaveLength(4)
      await userEvent.click(getRank('Alpha'))
      expect(
        (await screen.findAllByRole('option')).map(
          (option) => option.textContent,
        ),
      ).toEqual(['1', '2', '3', '4'])
      await userEvent.click(screen.getByRole('option', { name: '3' }))
      await pickRank('Bravo', 1)
      await pickRank('Charlie', 4)
      await pickRank('Delta', 2)
      await enterScores(['Bravo', '25'])

      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: null, rank: 3 },
        { teamId: 2, score: 25, rank: 1 },
        { teamId: 3, score: null, rank: 4 },
        { teamId: 4, score: null, rank: 2 },
      ])
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should offer the places up to the number of teams in the match', async () => {
      const match = createMatch(5, {
        status: READY,
        teams: [1, 2, 3].map((teamId, slot) => createMatchTeam(teamId, slot)),
      })
      await renderDialog(match, { settings: { matchSize: 4 }, ownTeamId: 1 })

      await userEvent.click(getRank('Alpha'))

      expect(
        (await screen.findAllByRole('option')).map(
          (option) => option.textContent,
        ),
      ).toEqual(['1', '2', '3'])
    })

    it('should give every place only once in a match of four', async () => {
      await renderDialog(fourWay(), { ...fourWayOptions, ownTeamId: 1 })
      await pickRank('Alpha', 1)
      await pickRank('Bravo', 1)
      await pickRank('Charlie', 3)
      await pickRank('Delta', 4)

      await submit('report')

      expect(getProblem()).toHaveTextContent(`${validation}.rankUnique`)
      expect(api.apiReport).not.toHaveBeenCalled()
    })

    it('should fill in the ranks that were reported', async () => {
      const match = fourWay(REPORTED)
      match.reportedByTeamId = 1
      match.teams = [3, 1, 4, 2].map((teamId, index) =>
        createMatchTeam(teamId, index, { rank: index + 1 }),
      )
      await renderDialog(match, { ...fourWayOptions, ownTeamId: 1 })

      expect(getRank('Charlie')).toHaveValue('1')
      expect(getRank('Alpha')).toHaveValue('2')
      expect(getRank('Delta')).toHaveValue('3')
      expect(getRank('Bravo')).toHaveValue('4')
    })

    it('should let the teams of a free-for-all with rank points share a place', async () => {
      const match = createMatch(5, {
        status: READY,
        stage: TournamentMatchStage.ROUND,
        teams: [1, 2, 3].map((teamId, slot) => createMatchTeam(teamId, slot)),
      })
      await renderDialog(match, {
        mode: TournamentMode.FFA_RANK_POINTS,
        ownTeamId: 1,
      })
      expect(text('rankPointsHint')).toBeInTheDocument()
      await pickRank('Alpha', 1)
      await pickRank('Bravo', 1)
      await pickRank('Charlie', 3)

      await submit('report')

      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
        { teamId: 1, score: null, rank: 1 },
        { teamId: 2, score: null, rank: 1 },
        { teamId: 3, score: null, rank: 3 },
      ])
    })

    describe('in-game score', () => {
      const ffaScore = () =>
        createMatch(5, {
          status: READY,
          stage: TournamentMatchStage.ROUND,
          teams: [1, 2, 3].map((teamId, slot) => createMatchTeam(teamId, slot)),
        })
      const options: DetailsOptions = {
        mode: TournamentMode.FFA_SCORE,
        ownTeamId: 1,
      }

      it('should ask for a score of every team and no place', async () => {
        await renderDialog(ffaScore(), options)

        expect(queryScores()).toHaveLength(3)
        expect(queryRanks()).toHaveLength(0)
        await enterScores(['Alpha', '5'], ['Bravo', '3'])

        await submit('report')

        expect(getProblem()).toHaveTextContent(`${validation}.required`)
        expect(api.apiReport).not.toHaveBeenCalled()
      })

      it('should take scores below zero and equal scores', async () => {
        await renderDialog(ffaScore(), options)
        await enterScores(['Alpha', '-5'], ['Bravo', '-5'], ['Charlie', '12'])

        await submit('report')

        expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 5, [
          { teamId: 1, score: -5, rank: null },
          { teamId: 2, score: -5, rank: null },
          { teamId: 3, score: 12, rank: null },
        ])
      })
    })
  })

  describe('the stream', () => {
    it('marks the match on stream and takes it off again', async () => {
      grantPermissions(STREAM_MATCH)
      const match = versus(READY)
      const view = await renderDialog(match)

      await userEvent.click(getButton(`${t}.showOnStream`))
      await flushPromises()

      expect(api.apiSetStreamMatch).toHaveBeenCalledExactlyOnceWith(7, 5)
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toBeUndefined()

      await view.rerender({
        details: detailsOf(match, { streamMatchId: 5 }),
      })
      expect(screen.getByTestId('match-dialog-on-stream')).toBeInTheDocument()

      await userEvent.click(getButton(`${t}.takeOffStream`))
      await flushPromises()

      expect(api.apiSetStreamMatch).toHaveBeenLastCalledWith(7, null)
    })

    it('should not offer it without the permission', async () => {
      await renderDialog(versus(READY))

      expect(
        screen.queryByTestId('match-dialog-stream'),
      ).not.toBeInTheDocument()
    })
  })

  describe('the server', () => {
    beforeEach(() => {
      grantPermissions(SET_SERVER)
    })

    const getServer = () =>
      screen.getByRole('combobox', { name: `${t}.server` })
    const pickServer = async (name: RegExp) => {
      await userEvent.click(getServer())
      await userEvent.click(await screen.findByRole('option', { name }))
    }
    const saveServer = async () => {
      await userEvent.click(getButton('form.save'))
      await flushPromises()
    }

    it('should offer the game servers to an admin, once the dialog opens', async () => {
      const view = await renderDialog(versus(READY), {}, false)
      expect(api.apiListServers).not.toHaveBeenCalled()

      await view.rerender({ modelValue: true })
      await flushPromises()
      await userEvent.click(getServer())

      expect(api.apiListServers).toHaveBeenCalledOnce()
      const options = await screen.findAllByRole('option')
      expect(options).toHaveLength(2)
      expect(options[0]).toHaveTextContent('10.0.0.5:27015')
      expect(options[0]).toHaveTextContent('Counter-Strike 2')
      expect(options[1]).toHaveTextContent('10.0.0.6:27016')
    })

    it('should save the server that was picked, then tell the page and stay open with the typed result', async () => {
      grantPermissions(SET_SERVER, SET_RESULT)
      const match = versus(READY)
      const view = await renderDialog(match)
      expect(getButton('form.save')).toBeDisabled()
      await enterScores(['Alpha', '3'])

      await pickServer(/10\.0\.0\.6:27016/)
      await saveServer()

      expect(api.apiSetServer).toHaveBeenCalledExactlyOnceWith(7, 5, 2)
      expect(view.emitted('changed')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getScore('Alpha')).toHaveValue(3)

      // the live update with the saved server fills the field, the typed result stays
      await view.rerender({
        match: { ...match, server: { id: 2, address: '10.0.0.6:27016' } },
      })
      expect(getButton('form.save')).toBeDisabled()
      expect(getScore('Alpha')).toHaveValue(3)
    })

    it('should stay open when saving the server fails', async () => {
      api.apiSetServer.mockResolvedValue(null)
      const view = await renderDialog(versus(READY))
      await pickServer(/10\.0\.0\.6:27016/)

      await saveServer()

      expect(api.apiSetServer).toHaveBeenCalledOnce()
      expect(view.emitted('changed')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should show the server of the match and take it off when it is cleared', async () => {
      const view = await renderDialog(
        versus(READY, null, { server: { id: 1, address: '10.0.0.5:27015' } }),
      )
      expect(
        within(getServer().closest('.v-field')!).getByText('10.0.0.5:27015'),
      ).toBeInTheDocument()
      expect(getButton('form.save')).toBeDisabled()

      await userEvent.click(screen.getByRole('button', { name: /^Clear/ }))
      await saveServer()

      expect(api.apiSetServer).toHaveBeenCalledExactlyOnceWith(7, 5, null)
      expect(view.emitted('changed')).toHaveLength(1)
    })

    it('should keep the server of the match among the options while the list is not there', async () => {
      api.apiListServers.mockResolvedValue([])
      await renderDialog(
        versus(READY, null, { server: { id: 9, address: '10.9.9.9:1' } }),
      )

      expect(
        within(getServer().closest('.v-field')!).getByText('10.9.9.9:1'),
      ).toBeInTheDocument()
    })

    const shownServer = () =>
      getServer()
        .closest('.v-field')
        ?.querySelector('.v-select__selection-text')?.textContent

    it('should show a server that is set while nobody picked one', async () => {
      const view = await renderDialog(versus(READY))
      expect(shownServer()).toBeUndefined()

      await view.rerender({
        match: versus(READY, null, {
          server: { id: 1, address: '10.0.0.5:27015' },
        }),
      })

      expect(shownServer()).toBe('10.0.0.5:27015')
      expect(getButton('form.save')).toBeDisabled()
    })

    it('should keep the server that was picked when the match gets another', async () => {
      const view = await renderDialog(versus(READY))
      await pickServer(/10\.0\.0\.6:27016/)

      await view.rerender({
        match: versus(READY, null, {
          server: { id: 1, address: '10.0.0.5:27015' },
        }),
      })

      expect(shownServer()).toBe('10.0.0.6:27016')
      expect(getButton('form.save')).toBeEnabled()
    })

    it('should offer the server for a match that waits for its teams as well', async () => {
      await renderDialog(createMatch(5, { status: PENDING }))

      expect(getServer()).toBeInTheDocument()
    })

    it('should not offer the servers to anyone else, nor load them', async () => {
      grantPermissions(REPORT, CONFIRM, DISPUTE, SET_RESULT)
      await renderDialog(versus(READY), { ownTeamId: 1 })

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      expect(queryButton('form.save')).not.toBeInTheDocument()
      expect(api.apiListServers).not.toHaveBeenCalled()
    })
  })

  describe('keeping up to date', () => {
    beforeEach(() => {
      grantPermissions(REPORT, CONFIRM, DISPUTE)
    })

    it('should not take the scores from under the fingers of the one who types', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 1 })
      await enterScores(['Alpha', '16'])

      // the page loads the tournament again and hands down new objects
      await view.rerender({
        match: versus(READY),
        details: detailsOf(versus(READY), { ownTeamId: 1 }),
      })

      expect(getScore('Alpha')).toHaveValue(16)
    })

    describe('a form that nobody touched', () => {
      it('should show the result that a team reports to an admin', async () => {
        grantPermissions(SET_RESULT)
        const view = await renderDialog(versus(READY))
        expect(getScore('Alpha')).toHaveValue(null)

        await view.rerender({
          match: versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        })

        expect(getScore('Alpha')).toHaveValue(16)
        expect(getScore('Bravo')).toHaveValue(12)
      })

      it('should enter the correction of a report, not the report the admin saw first', async () => {
        grantPermissions(SET_RESULT)
        const view = await renderDialog(
          versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        )

        await view.rerender({
          match: versus(REPORTED, [14, 12], { reportedByTeamId: 1 }),
        })
        await submit('setResult')

        // the untouched form took the correction, and so did the match it sends along
        expect(api.apiSetResult).toHaveBeenCalledExactlyOnceWith(
          7,
          5,
          [
            { teamId: 1, score: 14, rank: null },
            { teamId: 2, score: 12, rank: null },
          ],
          {
            status: REPORTED,
            teams: [
              { teamId: 1, score: 14, rank: 1 },
              { teamId: 2, score: 12, rank: 2 },
            ],
          },
        )
      })

      it('should show the changed report in the form of the team that reported', async () => {
        const view = await renderDialog(
          versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
          { ownTeamId: 1 },
        )

        await view.rerender({
          match: versus(REPORTED, [10, 12], { reportedByTeamId: 1 }),
        })

        expect(getScore('Alpha')).toHaveValue(10)
      })

      it('should show the ranks that change', async () => {
        const reported = (first: number) => {
          const match = fourWay(REPORTED)
          match.reportedByTeamId = 1
          match.teams = [1, 2, 3, 4].map((teamId, index) =>
            createMatchTeam(teamId, index, {
              rank: teamId === 1 ? first : teamId === first ? 1 : teamId,
            }),
          )
          return match
        }
        const view = await renderDialog(reported(1), {
          ...fourWayOptions,
          ownTeamId: 1,
        })
        expect(getRank('Alpha')).toHaveValue('1')

        await view.rerender({ match: reported(2) })

        expect(getRank('Alpha')).toHaveValue('2')
        expect(getRank('Bravo')).toHaveValue('1')
      })
    })

    describe('a form somebody typed in', () => {
      it('should keep what was typed when a report arrives', async () => {
        grantPermissions(SET_RESULT)
        const view = await renderDialog(versus(READY))
        await enterScores(['Alpha', '5'])

        await view.rerender({
          match: versus(REPORTED, [16, 12], { reportedByTeamId: 2 }),
        })

        expect(getScore('Alpha')).toHaveValue(5)
      })

      it('should keep the place that was picked', async () => {
        const view = await renderDialog(fourWay(), {
          ...fourWayOptions,
          ownTeamId: 1,
        })
        await pickRank('Alpha', 3)

        await view.rerender({ match: fourWay() })

        expect(getRank('Alpha')).toHaveValue('3')
      })

      it('should not carry the text over to another match', async () => {
        grantPermissions(SET_RESULT)
        const view = await renderDialog(versus(READY))
        await enterScores(['Alpha', '5'])

        await view.rerender({
          match: versus(REPORTED, [3, 1], { id: 8, reportedByTeamId: 1 }),
        })
        await submit('setResult')

        expect(api.apiSetResult).toHaveBeenCalledExactlyOnceWith(
          7,
          8,
          [
            { teamId: 1, score: 3, rank: null },
            { teamId: 2, score: 1, rank: null },
          ],
          {
            status: REPORTED,
            teams: [
              { teamId: 1, score: 3, rank: 1 },
              { teamId: 2, score: 1, rank: 2 },
            ],
          },
        )
      })

      it('should follow the server while only the scores were typed', async () => {
        grantPermissions(SET_RESULT, SET_SERVER)
        const view = await renderDialog(versus(READY))
        await enterScores(['Alpha', '5'])

        await view.rerender({
          match: versus(READY, null, {
            server: { id: 1, address: '10.0.0.5:27015' },
          }),
        })

        expect(getScore('Alpha')).toHaveValue(5)
        expect(
          screen
            .getByRole('combobox', { name: `${t}.server` })
            .closest('.v-field')
            ?.querySelector('.v-select__selection-text'),
        ).toHaveTextContent('10.0.0.5:27015')
      })

      it('should follow the scores while only the server was picked', async () => {
        grantPermissions(SET_RESULT, SET_SERVER)
        const view = await renderDialog(versus(READY))
        await userEvent.click(
          screen.getByRole('combobox', { name: `${t}.server` }),
        )
        await userEvent.click(
          await screen.findByRole('option', { name: /10\.0\.0\.6:27016/ }),
        )

        await view.rerender({
          match: versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        })

        expect(getScore('Alpha')).toHaveValue(16)
        expect(
          screen
            .getByRole('combobox', { name: `${t}.server` })
            .closest('.v-field')
            ?.querySelector('.v-select__selection-text'),
        ).toHaveTextContent('10.0.0.6:27016')
      })
    })

    it('should offer what the new status allows', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 2 })
      expect(queryScores()).toHaveLength(2)
      expect(queryButton(`${t}.confirm`)).not.toBeInTheDocument()

      await view.rerender({
        match: versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
      })

      expect(queryScores()).toHaveLength(0)
      expect(getButton(`${t}.confirm`)).toBeInTheDocument()
      expect(getButton(`${t}.dispute`)).toBeInTheDocument()
      expect(rows()).toEqual(['Alpha 16', 'Bravo 12'])
    })

    it('should show the scores that are reported while the dialog is closed', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 1 }, false)

      await view.rerender({
        match: versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        modelValue: true,
      })

      expect(getScore('Alpha')).toHaveValue(16)
    })

    it('should show another match when it is opened for it', async () => {
      const view = await renderDialog(
        versus(REPORTED, [16, 12], { reportedByTeamId: 1 }),
        { ownTeamId: 1 },
        false,
      )

      await view.rerender({
        match: versus(REPORTED, [3, 1], { id: 8, reportedByTeamId: 1 }),
        modelValue: true,
      })

      expect(getScore('Alpha')).toHaveValue(3)
      await userEvent.click(getButton(`${t}.correctReport`))
      await flushPromises()
      expect(api.apiReport).toHaveBeenCalledExactlyOnceWith(7, 8, [
        { teamId: 1, score: 3, rank: null },
        { teamId: 2, score: 1, rank: null },
      ])
    })

    it('should close when the match is gone', async () => {
      const view = await renderDialog(versus(READY), { ownTeamId: 1 })

      await view.rerender({ match: null })

      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should not close for a match that is not there while the dialog is closed', async () => {
      const view = await renderDialog(null, {}, false)

      await view.rerender({ match: null })

      expect(view.emitted('update:modelValue')).toBeUndefined()
    })
  })
})
