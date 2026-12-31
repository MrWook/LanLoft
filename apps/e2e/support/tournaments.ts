import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
} from '@playwright/test'
import { apiUrl, uniqueName } from './api'
import de from './i18n'
import { submitLogin } from './login'
import { waitForHydration } from './nuxt'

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

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

export const attendeePassword = 'E2e-Password-1234!'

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

// An attendee in the user group, who may sign up and report results but not manage tournaments. The request needs the
// admin session, the attendee logs in through the page in a browser context of their own, which the test closes.
export const loginAsAttendee = async (
  browser: Browser,
  request: APIRequestContext,
  path: string,
  username = uniqueName('tournament-attendee'),
) => {
  const typesResponse = await request.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = permissionGroups.find((group) => group.name === 'user')
  const response = await request.post(apiUrl('/admin/users'), {
    data: {
      username,
      password: attendeePassword,
      permissionGroupId: userGroup!.id,
      status: 'active',
    },
  })
  expect(response.status()).toBe(200)

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const attendee = await context.newPage()
  await attendee.goto(path)
  await waitForHydration(attendee)
  await submitLogin(attendee, username, attendeePassword)
  await expect(attendee.getByTestId('toast')).toContainText(de.login.success)
  return { context, attendee, username }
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
