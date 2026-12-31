import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
import {
  newAdminRequest,
  removeLeftovers,
  runAll,
  uniqueName,
} from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import {
  addGuestTeam,
  createTournament,
  playToEnd,
  seedByName,
  setTournamentStatus,
  startTournament,
  tournamentDetails,
} from '../../support/tournaments'

interface TournamentEntry {
  id: number
  name: string
}

const labels = de.pages.tournaments
const scoreLabel = (name: string) =>
  labels.match.scoreOf.replace('{name}', name)

// The tests run in parallel in one environment, so each one only removes the tournament that carries its own name
let base: string
let adminRequest: APIRequestContext

test.beforeEach(async () => {
  base = uniqueName('format')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await runAll(
    () =>
      removeLeftovers<TournamentEntry>(
        adminRequest,
        '/gaming/tournaments',
        (tournament) => tournament.name.startsWith(base),
        (tournament) => `/gaming/tournaments/${tournament.id}`,
      ),
    () => adminRequest.dispose(),
  )
})

// The guest teams a to d, the engine lets the one whose name comes first win in playToEnd
const teamNames = () =>
  ['a', 'b', 'c', 'd'].map((suffix) => `${base}-${suffix}`)

// A tournament of the mode with the four guest teams, seeded in the order of their names and started
const startWithFourTeams = async (mode: string) => {
  const id = await createTournament(adminRequest, { name: base, mode })
  await setTournamentStatus(adminRequest, id, 'registration')
  for (const name of teamNames()) {
    await addGuestTeam(adminRequest, id, name)
  }
  await seedByName(adminRequest, id)
  await startTournament(adminRequest, id)
  return id
}

const openTab = async (page: Page, id: number, tab: string) => {
  await page.goto(`/gaming/tournaments/${id}?tab=${tab}`)
  await waitForHydration(page)
}

const sectionHeadings = (page: Page) =>
  page.getByTestId('tournament-matches-section').getByRole('heading', {
    level: 2,
  })

const standingsRow = (page: Page, teamName: string) =>
  page
    .getByTestId('tournament-standings')
    .getByTestId('tournament-table-row')
    .filter({ hasText: teamName })

// The places of the four teams on the standings tab, which a team takes in the order of its name
const expectPlacesByName = async (page: Page, id: number) => {
  await openTab(page, id, 'standings')
  await expect(page.getByTestId('tournament-standings-hint')).toHaveCount(0)
  for (const [index, name] of teamNames().entries()) {
    await expect(standingsRow(page, name).getByRole('cell').first()).toHaveText(
      String(index + 1),
    )
  }
}

test('a double elimination shows the winners and the losers bracket and the grand final', async ({
  page,
}) => {
  const id = await startWithFourTeams('doubleElimination')

  await openTab(page, id, 'matches')
  await expect(sectionHeadings(page)).toHaveText([
    labels.brackets.winners,
    labels.brackets.losers,
    labels.stages.grandFinal,
  ])
  await expect(page.getByTestId('tournament-bracket')).toHaveCount(3)

  await playToEnd(adminRequest, id)
  await expectPlacesByName(page, id)

  // the team of the losers bracket lost the grand final, which needs no second one
  const { matches } = await tournamentDetails(adminRequest, id)
  expect(
    matches.filter(({ stage, isBye }) => stage === 'grandFinal' && !isBye),
  ).toHaveLength(1)
})

test('a placement elimination plays out the places of the losers in a bracket of their own', async ({
  page,
}) => {
  const id = await startWithFourTeams('placementElimination')

  // the losers of the semi finals only meet once both semi finals are played
  await playToEnd(adminRequest, id)

  await openTab(page, id, 'matches')
  await expect(sectionHeadings(page)).toHaveText([
    labels.brackets.main,
    labels.brackets.placement,
  ])
  const placement = page
    .getByTestId('tournament-matches-section')
    .filter({ hasText: labels.brackets.placement })
  await expect(placement.getByTestId('tournament-bracket-title')).toHaveText(
    labels.stages.places.replace('{from}', '3').replace('{to}', '4'),
  )
  const [, , third, fourth] = teamNames()
  await expect(placement.getByTestId('tournament-match-team')).toHaveCount(2)
  await expect(placement).toContainText(third)
  await expect(placement).toContainText(fourth)

  await expectPlacesByName(page, id)
})

test('a round robin keeps a league table, which a result set in the dialog changes', async ({
  page,
}) => {
  const id = await startWithFourTeams('roundRobin')
  const [first, second, third, fourth] = teamNames()

  await openTab(page, id, 'matches')
  await expect(sectionHeadings(page)).toHaveText([
    labels.table.header,
    labels.tabs.matches,
  ])
  const table = page.getByTestId('tournament-league-table')
  await expect(table.getByTestId('tournament-table-row')).toHaveCount(4)
  // four teams play three rounds of two matches
  await expect(page.getByTestId('tournament-match-list-round')).toHaveCount(3)
  await expect(page.getByTestId('tournament-match')).toHaveCount(6)

  // The admin enters the result of the match of the last two teams in the dialog, the later wins it
  const match = page
    .getByTestId('tournament-match')
    .filter({ has: page.getByText(third, { exact: true }) })
    .filter({ has: page.getByText(fourth, { exact: true }) })
  await match.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(scoreLabel(third), { exact: true }).fill('0')
  await dialog.getByLabel(scoreLabel(fourth), { exact: true }).fill('3')
  await dialog
    .getByRole('button', { name: labels.match.setResult, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.setResult.success,
  )

  // The cells: place, team, played, wins, draws, losses, score, difference, points
  const winnerRow = table
    .getByTestId('tournament-table-row')
    .filter({ hasText: fourth })
    .getByRole('cell')
  await expect(winnerRow.nth(2)).toHaveText('1')
  await expect(winnerRow.nth(3)).toHaveText('1')
  await expect(winnerRow.nth(6)).toHaveText('3:0')
  await expect(winnerRow.nth(7)).toHaveText('+3')
  await expect(winnerRow.nth(8)).toHaveText('3')

  await playToEnd(adminRequest, id)
  await openTab(page, id, 'standings')
  const standings = page.getByTestId('tournament-standings')
  await expect(standings.getByTestId('tournament-league-table')).toBeVisible()
  // the first team won all three matches, the last one beat only the third team
  const points = (name: string) =>
    standingsRow(page, name).getByRole('cell').nth(8)
  await expect(points(first)).toHaveText('9')
  await expect(points(second)).toHaveText('6')
  await expect(points(third)).toHaveText('0')
  await expect(points(fourth)).toHaveText('3')
  await expect(standingsRow(page, first).getByRole('cell').first()).toHaveText(
    '1',
  )
})
