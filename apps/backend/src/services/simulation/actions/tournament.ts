import { addMinutes } from 'date-fns'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import GamesRepository from '../../../db/repository/Games'
import TournamentRepository from '../../../db/repository/Tournament'
import {
  type LiveUser,
  liveUsers,
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  staffUser,
} from './helpers'
import type { ActionContext, ActionResult, SimulationAction } from './types'

// The simulation's tournaments are known by their name, the table has no author to tell them apart
export const SIM_TOURNAMENT_PREFIX = 'Sim Cup'

const TEAM_SIZE = 2
const MIN_TEAMS = 4
const MAX_TEAMS = 8
// How often the other team does not agree with a reported result, so the orga has a dispute to settle now and then
const DISPUTE_CHANCE = 0.2
// How likely registration closes once enough teams are complete, while people could still sign up
const EARLY_START_CHANCE = 0.3

const baseUrl = (id: number) => `/api/gaming/tournaments/${String(id)}`

// Two different scores, a single elimination has no draw
const randomScores = (random: () => number): [number, number] => {
  const first = randomInt(random, 0, 3)
  const second = randomInt(random, 0, 3)
  return first === second ? [first, first + 1] : [first, second]
}

const resultBody = (match: TournamentDetailsMatch, random: () => number) => {
  const scores = randomScores(random)
  return {
    teams: match.teams.map((team, index) => ({
      teamId: team.teamId,
      score: scores[index] ?? 0,
      rank: null,
    })),
  }
}

const create = async (context: ActionContext, count: number) => {
  const organizer = await staffUser(context, 'tournaments')
  if (!organizer) {
    return 'skipped'
  }
  const games = await new GamesRepository(context.fastify.db).findAll()
  const game = pick(context.random, games)
  return await send(context, organizer, {
    method: 'POST',
    url: '/api/gaming/tournaments',
    body: {
      name: `${SIM_TOURNAMENT_PREFIX} ${String(count + 1)}`,
      gameName: game?.name ?? null,
      mode: TournamentMode.SINGLE_ELIMINATION,
      startsAt: addMinutes(new Date(), 30).toISOString(),
      teamSize: TEAM_SIZE,
      minTeamSize: TEAM_SIZE,
      maxTeams: MAX_TEAMS,
      description: '',
      rules: '',
      settings: {},
    },
  })
}

const start = async (context: ActionContext, id: number) => {
  const organizer = await staffUser(context, 'tournaments')
  if (!organizer) {
    return 'skipped'
  }
  return await send(context, organizer, {
    method: 'POST',
    url: `${baseUrl(id)}/start`,
  })
}

// One attendee signs up: into a team that still needs a player, or with a team of their own
const register = async (
  context: ActionContext,
  details: TournamentDetails,
): Promise<ActionResult> => {
  const { tournament, teams } = details
  const memberIds = new Set(
    teams.flatMap((team) => team.members.map((member) => member.userId)),
  )
  const free = (await presentAttendees(context)).filter(
    (attendee) => !memberIds.has(attendee.id),
  )
  const completeCount = teams.filter(
    (team) => team.members.length >= tournament.minTeamSize,
  ).length
  const incomplete = teams.filter(
    (team) => team.members.length < tournament.teamSize,
  )
  const canSignUp =
    tournament.maxTeams === null || teams.length < tournament.maxTeams
  const joiner = pick(context.random, free)
  const canGrow = joiner !== undefined && (incomplete.length > 0 || canSignUp)

  if (
    completeCount >= MIN_TEAMS &&
    (!canGrow || context.random() < EARLY_START_CHANCE)
  ) {
    return await start(context, tournament.id)
  }
  if (!joiner || !canGrow) {
    return 'skipped'
  }

  const team = pick(context.random, incomplete)
  if (team) {
    return await send(context, joiner, {
      method: 'POST',
      url: `${baseUrl(tournament.id)}/teams/${String(team.id)}/join`,
    })
  }
  return await send(context, joiner, {
    method: 'POST',
    url: `${baseUrl(tournament.id)}/teams`,
    body: { name: `Team ${joiner.nickname ?? joiner.username}` },
  })
}

const membersOf = (
  details: TournamentDetails,
  teamIds: number[],
  users: LiveUser[],
) =>
  users.filter((user) =>
    details.teams.some(
      (team) =>
        teamIds.includes(team.id) &&
        team.members.some((member) => member.userId === user.id),
    ),
  )

// The result the details show, which the match routes compare with the match they find
const shownResult = (match: TournamentDetailsMatch) =>
  match.teams.map((team) => ({
    teamId: team.teamId,
    score: team.score,
    rank: team.rank,
  }))

const settle = async (
  context: ActionContext,
  details: TournamentDetails,
  match: TournamentDetailsMatch,
) => {
  const organizer = await staffUser(context, 'tournaments')
  if (!organizer) {
    return 'skipped'
  }
  // a reported result stands when nobody of the other team is left to answer it
  const body =
    match.status === TournamentMatchStatus.REPORTED
      ? { teams: shownResult(match) }
      : resultBody(match, context.random)
  return await send(context, organizer, {
    method: 'PUT',
    url: `${baseUrl(details.tournament.id)}/matches/${String(match.id)}/result`,
    body: {
      ...body,
      loaded: { status: match.status, teams: shownResult(match) },
    },
  })
}

// One match moves on: a team reports, the other confirms or disputes, the orga settles a dispute
const play = async (
  context: ActionContext,
  details: TournamentDetails,
): Promise<ActionResult> => {
  const waiting = details.matches.filter(
    (match) =>
      !match.isBye &&
      (match.status === TournamentMatchStatus.READY ||
        match.status === TournamentMatchStatus.REPORTED ||
        match.status === TournamentMatchStatus.DISPUTED),
  )
  const match = pick(context.random, waiting)
  if (!match) {
    return 'skipped'
  }
  if (match.status === TournamentMatchStatus.DISPUTED) {
    return await settle(context, details, match)
  }

  // An admin may delete or block a player during the match, so the players are read again
  const users = await liveUsers(context, 'attendee')
  const matchUrl = `${baseUrl(details.tournament.id)}/matches/${String(match.id)}`
  if (match.status === TournamentMatchStatus.REPORTED) {
    const others = match.teams
      .map((team) => team.teamId)
      .filter((teamId) => teamId !== match.reportedByTeamId)
    const answerer = pick(context.random, membersOf(details, others, users))
    if (!answerer) {
      return await settle(context, details, match)
    }
    const answer = context.random() < DISPUTE_CHANCE ? 'dispute' : 'confirm'
    return await send(context, answerer, {
      method: 'POST',
      url: `${matchUrl}/${answer}`,
      body: { loaded: { teams: shownResult(match) } },
    })
  }

  const reporter = pick(
    context.random,
    membersOf(
      details,
      match.teams.map((team) => team.teamId),
      users,
    ),
  )
  if (!reporter) {
    return await settle(context, details, match)
  }
  return await send(context, reporter, {
    method: 'POST',
    url: `${matchUrl}/report`,
    body: resultBody(match, context.random),
  })
}

// One step of the simulation's tournament: create it, open the registration, let the teams sign up, start it and
// play its matches to the end. The next call after the final starts the next tournament.
const tournament: SimulationAction = {
  name: 'tournament',
  weight: 4,
  async run(context) {
    const all = await new TournamentRepository(context.fastify.db).findAll(true)
    const own = all
      .filter((entry) => entry.name.startsWith(SIM_TOURNAMENT_PREFIX))
      .sort((a, b) => b.id - a.id)
    const current = own.find((entry) => entry.status !== TournamentStatus.DONE)
    if (!current) {
      return await create(context, own.length)
    }

    if (current.status === TournamentStatus.DRAFT) {
      const organizer = await staffUser(context, 'tournaments')
      if (!organizer) {
        return 'skipped'
      }
      return await send(context, organizer, {
        method: 'PUT',
        url: `${baseUrl(current.id)}/status`,
        body: { status: TournamentStatus.REGISTRATION },
      })
    }

    const reader = (await liveUsers(context)).at(0)
    if (!reader) {
      return 'skipped'
    }
    const details = await read(context, reader, baseUrl(current.id))
    if ('result' in details) {
      return details.result
    }
    const data = details.data as TournamentDetails
    return data.tournament.status === TournamentStatus.RUNNING
      ? await play(context, data)
      : await register(context, data)
  },
}

export default tournament
