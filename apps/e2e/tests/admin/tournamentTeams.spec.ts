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
  runAll,
  uniqueName,
} from '../../support/api'
import { createAttendee, loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  createTournament,
  setTournamentStatus,
  tournamentDetails,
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

interface GameServerEntry {
  id: number
  ip: string
}

const labels = de.pages.tournaments
const teamLabels = labels.teams

// The tests run in parallel in one environment, so each one only removes what carries its own name: the tournament
// is called like this, its teams and attendees add a suffix
let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]
// the address of the game server a test adds, which identifies it on the shared server list
let serverIp: string | null

test.beforeEach(async () => {
  base = uniqueName('teams')
  adminRequest = await newAdminRequest()
  contexts = []
  serverIp = null
})

test.afterEach(async () => {
  await runAll(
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
    () =>
      removeLeftovers<GameServerEntry>(
        adminRequest,
        '/gaming/game-server',
        (server) => server.ip === serverIp,
        (server) => `/gaming/game-server/${server.id}`,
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

// A tournament of teams with open sign-ups, the page shows its teams tab
const openTeamTournament = async (teamSize: number) => {
  const id = await createTournament(adminRequest, { name: base, teamSize })
  await setTournamentStatus(adminRequest, id, 'registration')
  return { id, path: `/gaming/tournaments/${id}?tab=teams` }
}

const openAsAdmin = async (page: Page, path: string) => {
  await page.goto(path)
  await waitForHydration(page)
  await waitForLiveUpdates(page)
}

const teamCard = (page: Page, name: string) =>
  page.getByTestId('team-card').filter({
    has: page.getByTestId('team-name').getByText(name, { exact: true }),
  })

// by the exact name, since a guest's name can start with another one's
const memberRow = (card: Locator, name: string) =>
  card
    .getByTestId('team-member')
    .filter({ has: card.page().getByText(name, { exact: true }) })

const memberCount = (count: number, size: number) =>
  teamLabels.members
    .replace('{n}', String(count))
    .replace('{size}', String(size))

// The question of a DialogConfirm, answered with its button
const confirm = async (page: Page, button: string) => {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: button, exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

const openAdminMenuItem = async (page: Page, testId: string) => {
  await page.getByTestId('tournament-admin-menu').click()
  await page.getByTestId(testId).click()
}

// A team of one user, which starts registered: only a team of guests counts as checked in when the admin adds it
const addUserTeam = async (id: number, name: string) => {
  await createAttendee(adminRequest, name)
  const response = await adminRequest.post(
    apiUrl(`/gaming/tournaments/${id}/admin/teams`),
    { data: { name, members: [{ username: name }] } },
  )
  expect(response.status()).toBe(200)
}

const statusOf = (page: Page) =>
  page.getByTestId('tournament-header').getByTestId('tournament-status')

test('a captain signs up a team, another attendee joins it and the captain renames the team and kicks the member', async ({
  browser,
}) => {
  const { path } = await openTeamTournament(2)
  const logins = await Promise.allSettled([
    loginAttendee(browser, path, 'captain'),
    loginAttendee(browser, path, 'member'),
  ])
  const [captain, member] = logins.map((login) => {
    if (login.status === 'rejected') {
      throw login.reason as Error
    }
    return login.value
  })
  const team = `${base}-team`
  const renamed = `${base}-renamed`

  // in a tournament of teams the sign-up asks for the name of the team
  await captain.attendee.getByTestId('tournament-sign-up').click()
  const signUp = captain.attendee.getByRole('dialog')
  await signUp.getByLabel(teamLabels.dialog.name, { exact: true }).fill(team)
  await signUp
    .getByRole('button', { name: teamLabels.signUp, exact: true })
    .click()
  await expect(captain.attendee.getByTestId('toast')).toContainText(
    labels.messages.signUp.success,
  )
  const ownCard = teamCard(captain.attendee, team)
  await expect(ownCard.getByTestId('team-own')).toBeVisible()
  await expect(
    memberRow(ownCard, captain.username).getByTestId('team-captain'),
  ).toBeVisible()
  await expect(ownCard.getByTestId('team-member-count')).toHaveText(
    memberCount(1, 2),
  )
  // the captain has a team and joins no other one
  await expect(ownCard.getByTestId('team-join')).toHaveCount(0)

  // the other attendee sees the new team without a reload and joins it
  const joinCard = teamCard(member.attendee, team)
  await joinCard.getByTestId('team-join').click()
  await expect(member.attendee.getByTestId('toast')).toContainText(
    labels.messages.joinTeam.success,
  )
  await expect(joinCard.getByTestId('team-own')).toBeVisible()
  await expect(ownCard.getByTestId('team-member-count')).toHaveText(
    memberCount(2, 2),
  )
  await expect(memberRow(ownCard, member.username)).toBeVisible()

  await ownCard.getByTestId('team-rename').click()
  const rename = captain.attendee.getByRole('dialog')
  await rename.getByLabel(teamLabels.dialog.name, { exact: true }).fill(renamed)
  await rename.getByRole('button', { name: de.form.edit, exact: true }).click()
  await expect(captain.attendee.getByTestId('toast')).toContainText(
    labels.messages.renameTeam.success,
  )
  const renamedCard = teamCard(captain.attendee, renamed)
  await expect(renamedCard).toBeVisible()
  await expect(teamCard(member.attendee, renamed)).toBeVisible()

  // the captain removes the others, not themself
  await expect(
    memberRow(renamedCard, captain.username).getByTestId('team-kick'),
  ).toHaveCount(0)
  await memberRow(renamedCard, member.username).getByTestId('team-kick').click()
  await confirm(captain.attendee, teamLabels.removeMemberDialog.confirm)
  await expect(captain.attendee.getByTestId('toast')).toContainText(
    labels.messages.kickMember.success,
  )
  await expect(renamedCard.getByTestId('team-member-count')).toHaveText(
    memberCount(1, 2),
  )

  // the one who was removed may join a team again
  const memberView = teamCard(member.attendee, renamed)
  await expect(memberView.getByTestId('team-own')).toHaveCount(0)
  await expect(memberView.getByTestId('team-join')).toBeVisible()
})

test('admin adds a team of a user and a guest, changes its members, renames and removes it', async ({
  page,
}) => {
  const { path } = await openTeamTournament(3)
  const username = `${base}-user`
  await createAttendee(adminRequest, username)
  const [team, renamed, guest, secondGuest] = [
    'team',
    'renamed',
    'guest',
    'guest2',
  ].map((suffix) => `${base}-${suffix}`)

  await openAsAdmin(page, path)
  await expect(page.getByTestId('teams-empty')).toBeVisible()

  await page.getByTestId('teams-add-team').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(teamLabels.dialog.name, { exact: true }).fill(team)
  const fields = dialog.getByTestId('team-member-field')
  await fields
    .first()
    .getByLabel(teamLabels.dialog.username, { exact: true })
    .fill(username)
  await dialog
    .getByRole('button', { name: labels.admin.addMember, exact: true })
    .click()
  await fields
    .nth(1)
    .getByLabel(teamLabels.dialog.isGuest, { exact: true })
    .check()
  await fields
    .nth(1)
    .getByLabel(teamLabels.dialog.guestName, { exact: true })
    .fill(guest)
  await dialog.getByRole('button', { name: de.add, exact: true }).click()
  await expect(dialog).toHaveCount(0)

  const card = teamCard(page, team)
  await expect(card.getByTestId('team-member-count')).toHaveText(
    memberCount(2, 3),
  )
  await expect(memberRow(card, username)).toBeVisible()
  await expect(memberRow(card, guest).getByTestId('team-guest')).toBeVisible()

  // a member of its own: one more guest, which fills the team
  await card.getByTestId('team-add-member').click()
  const memberDialog = page.getByRole('dialog')
  await memberDialog
    .getByLabel(teamLabels.dialog.isGuest, { exact: true })
    .check()
  await memberDialog
    .getByLabel(teamLabels.dialog.guestName, { exact: true })
    .fill(secondGuest)
  await memberDialog.getByRole('button', { name: de.add, exact: true }).click()
  await expect(memberDialog).toHaveCount(0)
  await expect(card.getByTestId('team-member-count')).toHaveText(
    memberCount(3, 3),
  )
  await expect(card.getByTestId('team-add-member')).toHaveCount(0)

  await memberRow(card, guest).getByTestId('team-remove-member').click()
  await confirm(page, teamLabels.removeMemberDialog.confirm)
  await expect(card.getByTestId('team-member-count')).toHaveText(
    memberCount(2, 3),
  )
  await expect(memberRow(card, guest)).toHaveCount(0)
  await expect(memberRow(card, secondGuest)).toBeVisible()

  await card.getByTestId('team-rename').click()
  await dialog.getByLabel(teamLabels.dialog.name, { exact: true }).fill(renamed)
  await dialog.getByRole('button', { name: de.form.edit, exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const renamedCard = teamCard(page, renamed)
  await expect(renamedCard).toBeVisible()

  await renamedCard.getByTestId('team-remove').click()
  await confirm(page, labels.admin.removeTeamDialog.confirm)
  await expect(page.getByTestId('team-card')).toHaveCount(0)
  await expect(page.getByTestId('teams-empty')).toBeVisible()
})

test('admin seeds the teams, checks one in, starts with the checked in teams, sets the match server and resets', async ({
  browser,
  page,
}) => {
  const { id, path } = await openTeamTournament(2)
  const [seeded, absent, own] = ['seeded', 'absent', 'own'].map(
    (suffix) => `${base}-${suffix}`,
  )
  await addUserTeam(id, absent)
  await addUserTeam(id, seeded)
  const captain = await loginAttendee(browser, path, 'captain')
  const signUp = await captain.context.request.post(
    apiUrl(`/gaming/tournaments/${id}/teams`),
    { data: { name: own } },
  )
  expect(signUp.status()).toBe(200)

  const randomOctet = () => Math.floor(Math.random() * 254) + 1
  serverIp = `10.${randomOctet()}.${randomOctet()}.${randomOctet()}`
  const serverAddress = `${serverIp}:27015`
  const server = await adminRequest.post(apiUrl('/gaming/game-server'), {
    data: {
      gamedigId: 'counterstrike2',
      ip: serverIp,
      port: '27015',
      customServer: true,
    },
  })
  expect(server.status()).toBe(200)

  await openAsAdmin(page, path)

  // the own team goes on the list first, the guest team after it and is moved up to the top
  await page.getByTestId('teams-edit-seeds').click()
  const seeds = page.getByRole('dialog')
  const seedRow = (section: string, name: string) =>
    seeds.getByTestId(section).getByTestId('seed-row').filter({ hasText: name })
  for (const name of [own, seeded]) {
    await seedRow('seeds-unseeded', name)
      .getByRole('button', { name: labels.admin.addSeed, exact: true })
      .click()
  }
  await seedRow('seeds-seeded', seeded)
    .getByRole('button', { name: labels.admin.moveUp, exact: true })
    .click()
  await expect(
    seeds.getByTestId('seeds-seeded').getByTestId('seed-name'),
  ).toHaveText([seeded, own])
  await expect(
    seeds.getByTestId('seeds-unseeded').getByTestId('seed-name'),
  ).toHaveText([absent])
  await seeds.getByRole('button', { name: de.form.save, exact: true }).click()
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.setSeeds.success,
  )
  const seedOf = (position: number) =>
    labels.teams.seed.replace('{n}', String(position))
  await expect(teamCard(page, seeded).getByTestId('team-seed')).toHaveText(
    seedOf(1),
  )
  await expect(teamCard(page, own).getByTestId('team-seed')).toHaveText(
    seedOf(2),
  )
  await expect(teamCard(page, absent).getByTestId('team-seed')).toHaveCount(0)

  await openAdminMenuItem(page, 'tournament-status-checkIn')
  await expect(statusOf(page)).toHaveText(labels.statuses.checkIn)

  // the captain checks the own team in from the header, the admin checks in the guest team on its card
  await expect(statusOf(captain.attendee)).toHaveText(labels.statuses.checkIn)
  await captain.attendee
    .getByTestId('tournament-header')
    .getByTestId('tournament-check-in')
    .click()
  await expect(captain.attendee.getByTestId('toast')).toContainText(
    labels.messages.checkIn.success,
  )
  await expect(
    captain.attendee
      .getByTestId('tournament-header')
      .getByTestId('tournament-check-in'),
  ).toHaveText(teamLabels.checkOut)
  await teamCard(page, seeded).getByTestId('team-check-in').click()
  for (const name of [seeded, own]) {
    await expect(teamCard(page, name).getByTestId('team-status')).toHaveText(
      labels.teamStatuses.checkedIn,
    )
  }
  await expect(teamCard(page, absent).getByTestId('team-status')).toHaveText(
    labels.teamStatuses.registered,
  )

  await openAdminMenuItem(page, 'tournament-start')
  await confirm(page, labels.admin.startDialog.confirm)
  await expect(statusOf(page)).toHaveText(labels.statuses.running)
  // the team that did not check in does not play
  await expect(
    page.getByTestId('teams-not-started').getByTestId('team-name'),
  ).toHaveText([absent])

  await page.getByTestId('tournament-tab-matches').click()
  await tournamentMatch(page, seeded).click()
  const match = page.getByRole('dialog')
  await expect(match.getByTestId('match-dialog-status')).toBeVisible()
  await expect(match).toContainText(labels.match.noServer)
  await selectOption(match, labels.match.server, serverAddress)
  await match.getByRole('button', { name: de.form.save, exact: true }).click()
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.setServer.success,
  )
  // the dialog closes once the server is set, opened again it shows the address
  await expect(match).toHaveCount(0)
  await tournamentMatch(page, seeded).click()
  await expect(match.getByTestId('match-dialog-address')).toHaveText(
    serverAddress,
  )
  await match.getByRole('button', { name: de.form.close, exact: true }).click()
  await expect(match).toHaveCount(0)

  // the captain finds the server in the match, without a reload
  await captain.attendee.getByTestId('tournament-tab-matches').click()
  await tournamentMatch(captain.attendee, seeded).click()
  await expect(
    captain.attendee.getByRole('dialog').getByTestId('match-dialog-address'),
  ).toHaveText(serverAddress)

  await openAdminMenuItem(page, 'tournament-reset')
  await confirm(page, labels.admin.resetDialog.confirm)
  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.reset.success,
  )
  await expect(statusOf(page)).toHaveText(labels.statuses.checkIn)
  // the matches are gone, the seeds stay
  const details = await tournamentDetails(adminRequest, id)
  expect(details.matches).toHaveLength(0)
  await page.getByTestId('tournament-tab-teams').click()
  await expect(teamCard(page, seeded).getByTestId('team-seed')).toHaveText(
    seedOf(1),
  )
})
