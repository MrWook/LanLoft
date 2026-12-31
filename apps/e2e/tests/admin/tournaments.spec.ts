import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  addGuestTeam,
  createTournament,
  matchTeamRow,
  setTournamentStatus,
  signUpSolo,
  startTournament,
  tournamentCard,
  tournamentMatch,
} from '../../support/tournaments'
import { selectOption } from '../../support/vuetify'

interface TournamentEntry {
  id: number
  name: string
}

interface UserEntry {
  id: number
  username: string
}

interface TournamentDetails {
  tournament: { status: string }
  matches: { status: string }[]
}

const labels = de.pages.tournaments
const scoreLabel = (name: string) =>
  labels.match.scoreOf.replace('{name}', name)

// The tests run in parallel in one environment, so each one only removes what carries its own name: the tournament
// is called like this, the attendees add a suffix
let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('tournament')
  adminRequest = await newAdminRequest()
  contexts = []
})

// Runs every step, also when one of the steps before failed, and fails with all the failures
const runAll = async (...steps: (() => Promise<unknown>)[]) => {
  const errors: unknown[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, 'The cleanup of the test failed')
  }
}

test.afterEach(async () => {
  await runAll(
    // the contexts of the attendees, closing one that is gone already is no failure
    () => Promise.allSettled(contexts.map((context) => context.close())),
    // the tournaments first, the attendees are members of their teams
    () =>
      removeLeftovers<TournamentEntry>(
        adminRequest,
        '/gaming/tournaments',
        (tournament) => tournament.name.startsWith(base),
        (tournament) => `/gaming/tournaments/${tournament.id}`,
      ),
    () =>
      removeLeftovers<UserEntry>(
        adminRequest,
        '/admin/users',
        (user) => user.username.startsWith(base),
        (user) => `/admin/users/${user.id}`,
      ),
    () => adminRequest.dispose(),
  )
})

const loginAttendee = async (
  browser: Browser,
  path: string,
  suffix: string,
) => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    path,
    `${base}-${suffix}`,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

const statusOf = (page: Page) =>
  page.getByTestId('tournament-header').getByTestId('tournament-status')

// Opens the match of a team and returns the dialog of the match
const openMatch = async (page: Page, teamName: string) => {
  await tournamentMatch(page, teamName).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('match-dialog-status')).toBeVisible()
  return dialog
}

// The hint of the match dialog with that text, the dialog has one for its form as well
const hintOf = (dialog: Locator, text: string) =>
  dialog.getByTestId('match-dialog-hint').filter({ hasText: text })

// A team reports its result in the match against another one
const reportResult = async (
  page: Page,
  scores: { own: [string, number]; opponent: [string, number] },
) => {
  const dialog = await openMatch(page, scores.opponent[0])
  await dialog
    .getByLabel(scoreLabel(scores.own[0]), { exact: true })
    .fill(String(scores.own[1]))
  await dialog
    .getByLabel(scoreLabel(scores.opponent[0]), { exact: true })
    .fill(String(scores.opponent[1]))
  await dialog
    .getByRole('button', { name: labels.match.report, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
}

// A single elimination tournament with two attendees, who are logged in on its page before it starts
const startDuel = async (browser: Browser) => {
  const id = await createTournament(adminRequest, { name: base })
  await setTournamentStatus(adminRequest, id, 'registration')
  const path = `/gaming/tournaments/${id}`
  // Both logins are settled before a failure ends the test, so the cleanup does not run while the other one is still
  // creating its user
  const logins = await Promise.allSettled([
    loginAttendee(browser, path, 'a'),
    loginAttendee(browser, path, 'b'),
  ])
  const [first, second] = logins.map((login) => {
    if (login.status === 'rejected') {
      throw login.reason as Error
    }
    return login.value
  })

  await signUpSolo(first.context.request, id)
  await signUpSolo(second.context.request, id)
  await startTournament(adminRequest, id)

  // the matches come in by the live update, the pages have been open since before the start
  await expect(tournamentMatch(first.attendee, second.username)).toBeVisible()
  await expect(tournamentMatch(second.attendee, first.username)).toBeVisible()
  return { id, path, first, second }
}

// The card of the tournament in a section of the list
const cardIn = (page: Page, section: string) =>
  page.getByTestId(section).locator(tournamentCard(page, base))

// The place of a team in the standings, the cell of its name has more text when the team is the user's own
const placeOf = (page: Page, teamName: string) =>
  page
    .getByTestId('tournament-standings')
    .getByTestId('tournament-table-row')
    .filter({ hasText: teamName })
    .getByRole('cell')
    .first()

test('admin adds a tournament, opens its registration and finds it on the list', async ({
  page,
}) => {
  await page.goto('/gaming/tournaments')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.dialog.name, { exact: true }).fill(base)
  await selectOption(dialog, labels.dialog.mode, labels.modes.singleElimination)
  await dialog
    .getByLabel(labels.dialog.description, { exact: true })
    .fill('added by e2e')
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  // a tournament is a draft, which only the admins see, until its registration opens
  const draft = cardIn(page, 'tournaments-drafts')
  await expect(draft).toBeVisible()
  await expect(draft.getByTestId('tournament-status')).toHaveText(
    labels.statuses.draft,
  )
  await expect(draft.getByTestId('tournament-mode')).toHaveText(
    labels.modes.singleElimination,
  )

  await draft.getByRole('link', { name: base, exact: true }).click()
  await expect(page).toHaveURL(/\/gaming\/tournaments\/\d+$/)
  await expect(page.getByTestId('tournament-header')).toContainText(base)
  await expect(statusOf(page)).toHaveText(labels.statuses.draft)

  await page.getByTestId('tournament-admin-menu').click()
  await page.getByTestId('tournament-status-registration').click()
  await expect(statusOf(page)).toHaveText(labels.statuses.registration)

  await page.goto('/gaming/tournaments')
  await waitForHydration(page)

  const card = cardIn(page, 'tournaments-open')
  await expect(card).toBeVisible()
  await expect(card.getByTestId('tournament-status')).toHaveText(
    labels.statuses.registration,
  )
  await expect(cardIn(page, 'tournaments-drafts')).toHaveCount(0)
})

test('an attendee signs up, plays against a guest team and takes first place once the admin confirms', async ({
  browser,
  page,
}) => {
  const id = await createTournament(adminRequest, { name: base })
  await setTournamentStatus(adminRequest, id, 'registration')
  const path = `/gaming/tournaments/${id}`
  const guest = `${base}-guest`
  const { attendee, username } = await loginAttendee(browser, path, 'a')
  const header = attendee.getByTestId('tournament-header')

  // a tournament of single players signs up without a dialog
  await header
    .getByRole('button', { name: labels.teams.signUp, exact: true })
    .click()
  await expect(header.getByTestId('tournament-leave')).toBeVisible()
  await expect(header.getByTestId('tournament-sign-up')).toHaveCount(0)

  await addGuestTeam(adminRequest, id, guest)

  // the admin starts the tournament through the menu of the header
  await page.goto(path)
  await waitForHydration(page)
  await waitForLiveUpdates(page)
  await page.getByTestId('tournament-admin-menu').click()
  await page.getByTestId('tournament-start').click()
  await page
    .getByRole('dialog')
    .getByRole('button', {
      name: labels.admin.startDialog.confirm,
      exact: true,
    })
    .click()
  await expect(statusOf(page)).toHaveText(labels.statuses.running)

  // two teams play one match, the final. The attendee's page shows it without a reload.
  await expect(statusOf(attendee)).toHaveText(labels.statuses.running)
  await expect(tournamentMatch(attendee, guest)).toBeVisible()
  await expect(
    tournamentMatch(attendee, guest).getByTestId('tournament-match-status'),
  ).toHaveText(labels.matchStatuses.ready)

  await reportResult(attendee, {
    own: [username, 16],
    opponent: [guest, 12],
  })

  await expect(
    tournamentMatch(attendee, guest).getByTestId('tournament-match-status'),
  ).toHaveText(labels.matchStatuses.reported)
  // nobody of the guest team can confirm, which an admin does
  const reported = await openMatch(attendee, guest)
  await expect(reported.getByTestId('match-dialog-reported-by')).toContainText(
    username,
  )
  await expect(hintOf(reported, labels.match.guestsHint)).toBeVisible()
  await expect(
    hintOf(reported, labels.match.waitingForConfirmation),
  ).toHaveCount(0)
  await reported
    .getByRole('button', { name: de.form.close, exact: true })
    .click()
  await expect(reported).toHaveCount(0)

  // the admin takes the reported result over with a click on set result
  await expect(
    tournamentMatch(page, guest).getByTestId('tournament-match-status'),
  ).toHaveText(labels.matchStatuses.reported)
  const decision = await openMatch(page, guest)
  await expect(hintOf(decision, labels.match.guestsHint)).toBeVisible()
  await expect(
    decision.getByLabel(scoreLabel(username), { exact: true }),
  ).toHaveValue('16')
  await expect(
    decision.getByLabel(scoreLabel(guest), { exact: true }),
  ).toHaveValue('12')
  await decision
    .getByRole('button', { name: labels.match.setResult, exact: true })
    .click()
  await expect(decision).toHaveCount(0)

  await expect(statusOf(page)).toHaveText(labels.statuses.done)
  await expect(statusOf(attendee)).toHaveText(labels.statuses.done)
  await attendee.getByTestId('tournament-tab-standings').click()
  await expect(attendee).toHaveURL(/tab=standings/)
  await expect(placeOf(attendee, username)).toHaveText('1')
  await expect(placeOf(attendee, guest)).toHaveText('2')
})

test('the opponent sees a reported result live, confirms it and the final shows the winner', async ({
  browser,
}) => {
  const { first, second } = await startDuel(browser)
  const [winner, loser] = [first.username, second.username]

  await reportResult(first.attendee, {
    own: [winner, 16],
    opponent: [loser, 12],
  })

  // the team that reported waits for the other one, which is no guest team here
  const waiting = await openMatch(first.attendee, loser)
  await expect(
    hintOf(waiting, labels.match.waitingForConfirmation),
  ).toBeVisible()
  await expect(hintOf(waiting, labels.match.guestsHint)).toHaveCount(0)
  await waiting
    .getByRole('button', { name: de.form.close, exact: true })
    .click()
  await expect(waiting).toHaveCount(0)

  // the opponent did not reload, the report is pushed
  await expect(
    tournamentMatch(second.attendee, winner).getByTestId(
      'tournament-match-status',
    ),
  ).toHaveText(labels.matchStatuses.reported)
  await expect(
    matchTeamRow(second.attendee, winner, winner).getByTestId(
      'tournament-match-score',
    ),
  ).toHaveText('16')
  await expect(
    matchTeamRow(second.attendee, winner, loser).getByTestId(
      'tournament-match-score',
    ),
  ).toHaveText('12')

  const confirmation = await openMatch(second.attendee, winner)
  await expect(
    confirmation.getByTestId('match-dialog-reported-by'),
  ).toContainText(winner)
  await confirmation
    .getByRole('button', { name: labels.match.confirm, exact: true })
    .click()
  await expect(confirmation).toHaveCount(0)

  // the final is over, so is the tournament
  await expect(statusOf(second.attendee)).toHaveText(labels.statuses.done)
  await expect(
    tournamentMatch(second.attendee, winner).getByTestId(
      'tournament-match-status',
    ),
  ).toHaveCount(0)
  await expect(matchTeamRow(second.attendee, winner, winner)).toContainText(
    labels.match.winner,
  )
  await expect(matchTeamRow(second.attendee, winner, loser)).not.toContainText(
    labels.match.winner,
  )

  // the one who reported sees it as well, without a reload
  await expect(statusOf(first.attendee)).toHaveText(labels.statuses.done)
  await expect(matchTeamRow(first.attendee, loser, winner)).toContainText(
    labels.match.winner,
  )

  await second.attendee.getByTestId('tournament-tab-standings').click()
  await expect(placeOf(second.attendee, winner)).toHaveText('1')
  await expect(placeOf(second.attendee, loser)).toHaveText('2')
})

test('a disputed result is decided by the admin', async ({ browser, page }) => {
  const { id, path, first, second } = await startDuel(browser)
  const [reporter, disputer] = [first.username, second.username]

  await reportResult(first.attendee, {
    own: [reporter, 16],
    opponent: [disputer, 12],
  })

  await expect(
    tournamentMatch(second.attendee, reporter).getByTestId(
      'tournament-match-status',
    ),
  ).toHaveText(labels.matchStatuses.reported)
  const dialog = await openMatch(second.attendee, reporter)
  await dialog
    .getByRole('button', { name: labels.match.dispute, exact: true })
    .click()
  // the question opens on top of the dialog of the match
  await second.attendee
    .getByRole('dialog')
    .filter({ hasText: labels.match.disputeDialog.text })
    .getByRole('button', {
      name: labels.match.disputeDialog.confirm,
      exact: true,
    })
    .click()
  await expect(second.attendee.getByRole('dialog')).toHaveCount(0)

  // both of them see it, without a reload
  await expect(
    tournamentMatch(second.attendee, reporter).getByTestId(
      'tournament-match-status',
    ),
  ).toHaveText(labels.matchStatuses.disputed)
  await expect(
    tournamentMatch(first.attendee, disputer).getByTestId(
      'tournament-match-status',
    ),
  ).toHaveText(labels.matchStatuses.disputed)

  await page.goto(path)
  await waitForHydration(page)
  await expect(
    tournamentMatch(page, reporter).getByTestId('tournament-match-status'),
  ).toHaveText(labels.matchStatuses.disputed)
  const decision = await openMatch(page, reporter)
  await expect(hintOf(decision, labels.match.decideHint)).toBeVisible()
  // the admin does not take the report over, the other team wins
  await decision.getByLabel(scoreLabel(reporter), { exact: true }).fill('10')
  await decision.getByLabel(scoreLabel(disputer), { exact: true }).fill('14')
  await decision
    .getByRole('button', { name: labels.match.setResult, exact: true })
    .click()
  await expect(decision).toHaveCount(0)

  await expect(statusOf(page)).toHaveText(labels.statuses.done)
  await expect(
    tournamentMatch(page, reporter).getByTestId('tournament-match-status'),
  ).toHaveCount(0)
  await expect(matchTeamRow(page, reporter, disputer)).toContainText(
    labels.match.winner,
  )
  await expect(matchTeamRow(page, reporter, reporter)).not.toContainText(
    labels.match.winner,
  )

  const response = await adminRequest.get(apiUrl(`/gaming/tournaments/${id}`))
  expect(response.status()).toBe(200)
  const details = (await response.json()) as TournamentDetails
  expect(details.tournament.status).toBe('done')
  expect(details.matches.map(({ status }) => status)).toEqual(['done'])
})
