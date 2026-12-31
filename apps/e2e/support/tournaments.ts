import { type APIRequestContext, expect, type Page } from '@playwright/test'
import { apiUrl, uniqueName } from './api'

interface TournamentBody {
  name: string
  gameName: string | null
  mode: string
  teamSize: number
  minTeamSize: number
  maxTeams: number | null
  startsAt: string
  description: string
  rules: string
  settings: Record<string, unknown>
}

const tournamentsPath = (id: number) => `/gaming/tournaments/${id}`

// A tournament of single players that has not opened its registration yet. `overwrite` replaces what the test needs
// differently, e.g. the name, which every test takes from uniqueName().
export const createTournament = async (
  request: APIRequestContext,
  overwrite: Partial<TournamentBody> = {},
) => {
  const body: TournamentBody = {
    name: uniqueName('tournament'),
    gameName: null,
    mode: 'singleElimination',
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: null,
    startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    description: 'created by e2e',
    rules: '',
    settings: {},
    ...overwrite,
  }
  const response = await request.post(apiUrl('/gaming/tournaments'), {
    data: body,
  })
  expect(response.status()).toBe(200)
  return ((await response.json()) as { id: number }).id
}

export const setTournamentStatus = async (
  request: APIRequestContext,
  id: number,
  status: 'draft' | 'registration' | 'checkIn',
) => {
  const response = await request.put(apiUrl(`${tournamentsPath(id)}/status`), {
    data: { status },
  })
  expect(response.status()).toBe(200)
}

export const startTournament = async (
  request: APIRequestContext,
  id: number,
) => {
  const response = await request.post(apiUrl(`${tournamentsPath(id)}/start`))
  expect(response.status()).toBe(200)
}

// A team of one guest, which has no account to sign in with
export const addGuestTeam = async (
  request: APIRequestContext,
  id: number,
  name: string,
) => {
  const response = await request.post(
    apiUrl(`${tournamentsPath(id)}/admin/teams`),
    { data: { name, members: [{ guestName: name }] } },
  )
  expect(response.status()).toBe(200)
}

// A player signs up alone, in a tournament of single players the name of the team is theirs
export const signUpSolo = async (request: APIRequestContext, id: number) => {
  const response = await request.post(apiUrl(`${tournamentsPath(id)}/teams`), {
    data: {},
  })
  expect(response.status()).toBe(200)
}

// A tournament on the list page by its name
export const tournamentCard = (page: Page, name: string) =>
  page.getByTestId('tournament-card').filter({
    has: page.getByTestId('widget-header-text').getByText(name, {
      exact: true,
    }),
  })

// The button of the match a team plays in, on the matches tab
export const tournamentMatch = (page: Page, teamName: string) =>
  page.getByTestId('tournament-match').filter({
    has: page
      .getByTestId('tournament-match-team')
      .filter({ has: page.getByText(teamName, { exact: true }) }),
  })

// The row of a team in a match button
export const matchTeamRow = (page: Page, inMatchOf: string, teamName: string) =>
  tournamentMatch(page, inMatchOf)
    .getByTestId('tournament-match-team')
    .filter({ has: page.getByText(teamName, { exact: true }) })

export interface TournamentDetailsMatch {
  id: number
  stage: string
  status: string
  isBye: boolean
  teams: {
    teamId: number
    slot: number
    score: number | null
    rank: number | null
  }[]
}

export interface TournamentDetails {
  tournament: { status: string }
  teams: { id: number; name: string }[]
  matches: TournamentDetailsMatch[]
}

export const tournamentDetails = async (
  request: APIRequestContext,
  id: number,
) => {
  const response = await request.get(apiUrl(tournamentsPath(id)))
  expect(response.status()).toBe(200)
  return (await response.json()) as TournamentDetails
}

// The admin puts the seeds in the order of the names, so the draw of the start is the same on every run
export const seedByName = async (request: APIRequestContext, id: number) => {
  const { teams } = await tournamentDetails(request, id)
  const teamIds = [...teams]
    .sort((first, second) => first.name.localeCompare(second.name))
    .map((team) => team.id)
  const response = await request.put(
    apiUrl(`${tournamentsPath(id)}/admin/seeds`),
    { data: { teamIds } },
  )
  expect(response.status()).toBe(200)
}

// The admin plays every match that is ready until the tournament is over. The team whose name comes first wins
// each match 2:1, so the places follow the order of the names.
export const playToEnd = async (request: APIRequestContext, id: number) => {
  // a tournament of four teams is over after a handful of rounds, the limit only keeps a broken one from looping
  for (let round = 0; round < 20; round++) {
    const { tournament, teams, matches } = await tournamentDetails(request, id)
    if (tournament.status === 'done') {
      return
    }
    const nameOf = (teamId: number) =>
      teams.find((team) => team.id === teamId)?.name ?? ''
    const ready = matches.filter(
      (match) => match.status === 'ready' && !match.isBye,
    )
    expect(ready.length).toBeGreaterThan(0)
    for (const match of ready) {
      const [winner] = [...match.teams].sort((first, second) =>
        nameOf(first.teamId).localeCompare(nameOf(second.teamId)),
      )
      const response = await request.put(
        apiUrl(`${tournamentsPath(id)}/matches/${match.id}/result`),
        {
          data: {
            teams: match.teams.map(({ teamId }) => ({
              teamId,
              score: teamId === winner.teamId ? 2 : 1,
              rank: null,
            })),
            loaded: {
              status: match.status,
              teams: match.teams.map(({ teamId, score, rank }) => ({
                teamId,
                score,
                rank,
              })),
            },
          },
        },
      )
      expect(response.status()).toBe(200)
    }
  }
  throw new Error(`Tournament ${id} did not end`)
}
