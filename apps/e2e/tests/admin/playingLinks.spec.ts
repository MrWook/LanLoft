import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import { createAttendee, loginAsAttendee } from '../../support/attendee'
import {
  type EtiMachine,
  etiMachine,
  playerIdOf,
  reportPlaying,
} from '../../support/eti'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { typeOption, widgetByTitle } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

// A link changes the name every viewer sees on a chip, so each test reports on a seeded game of its own, which no
// other test plays
const claimGame = { etiId: 'gangbeasts', name: 'Gang Beasts' }
const takenGame = { etiId: 'pummel', name: 'Pummel Party' }
const linkGame = { etiId: 'ocooked2', name: 'Overcooked 2' }
const pagePath = '/gaming/playing'

// The users of a test are named like this with a suffix, so the cleanup finds them also when the test failed
let base: string
let machines: EtiMachine[]
let contexts: BrowserContext[]

test.beforeEach(() => {
  base = uniqueName('playing-link')
  machines = []
  contexts = []
})

test.afterEach(async ({ request }) => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // Reporting without a game ends the sessions, so a rerun starts with the machines off the page. Deleting a user
  // deletes their links as well.
  await Promise.allSettled(
    machines.map((machine) => reportPlaying(request, machine)),
  )
  await removeLeftovers<UserEntry>(
    request,
    '/admin/users',
    (user) => user.username.startsWith(base),
    (user) => `/admin/users/${user.id}`,
  )
})

const reportMachine = async (
  request: APIRequestContext,
  id: string,
  etiGameId: string,
) => {
  const machine = etiMachine(id)
  machines.push(machine)
  await reportPlaying(request, machine, etiGameId)
  return machine
}

// The chip of a player, which opens its menu on a click
const playerChip = (game: Locator, name: string) =>
  game.getByText(name, { exact: true })

const openPlayerMenu = async (page: Page, game: Locator, name: string) => {
  const menu = page.getByTestId('playing-player-menu')
  // A write closes its menu, which fades out for a moment after the chip already shows the new name: a click on the
  // chip meanwhile only toggles the closing menu, and the fading one would pass for the new one
  await expect(menu).toBeHidden()
  await playerChip(game, name).click()
  await expect(menu).toBeVisible()
  return menu
}

const userIdOf = async (request: APIRequestContext, username: string) => {
  const response = await request.get(apiUrl('/admin/users'))
  expect(response.status()).toBe(200)
  const users = (await response.json()) as UserEntry[]
  const user = users.find((entry) => entry.username === username)
  if (!user) {
    throw new Error(`There is no user "${username}"`)
  }
  return user.id
}

test('an attendee claims a machine as theirs and gives it up again', async ({
  browser,
  request,
}) => {
  const machine = await reportMachine(
    request,
    'playing-link-claim',
    claimGame.etiId,
  )
  const login = await loginAsAttendee(browser, request, pagePath, base)
  contexts.push(login.context)
  const { attendee, username } = login
  const game = widgetByTitle(attendee, claimGame.name)

  const menu = await openPlayerMenu(attendee, game, machine.player_name)
  // an attendee may only claim and give up, linking someone else is for staff
  await expect(menu.getByTestId('playing-link-picker')).toBeHidden()
  await menu.getByTestId('playing-claim').click()

  // the attendee has no nickname, so the chip shows the username
  await expect(playerChip(game, username)).toBeVisible()
  await expect(playerChip(game, machine.player_name)).toBeHidden()

  await (
    await openPlayerMenu(attendee, game, username)
  )
    .getByTestId('playing-unclaim')
    .click()

  await expect(playerChip(game, machine.player_name)).toBeVisible()
  await expect(playerChip(game, username)).toBeHidden()
})

test('a machine someone else holds cannot be claimed', async ({
  browser,
  request,
}) => {
  const machine = await reportMachine(
    request,
    'playing-link-taken',
    takenGame.etiId,
  )
  const holder = `${base}-holder`
  await createAttendee(request, holder)
  const playerId = await playerIdOf(
    request,
    takenGame.etiId,
    machine.player_name,
  )
  const userId = await userIdOf(request, holder)
  const linked = await request.put(
    apiUrl(`/gaming/playing/player/${playerId}/link`),
    { data: { userId } },
  )
  expect(linked.status()).toBe(204)

  const login = await loginAsAttendee(
    browser,
    request,
    pagePath,
    `${base}-claimer`,
  )
  contexts.push(login.context)
  const claimed = await login.attendee.request.post(
    apiUrl(`/gaming/playing/player/${playerId}/claim`),
  )

  expect(claimed.status()).toBe(409)
  expect(((await claimed.json()) as { code: string }).code).toBe(
    'playerAlreadyLinked',
  )
  expect(await playerIdOf(request, takenGame.etiId, holder)).toBe(playerId)
})

test('admin links a machine to a user and clears the link again', async ({
  page,
  request,
}) => {
  const machine = await reportMachine(
    request,
    'playing-link-admin',
    linkGame.etiId,
  )
  const username = `${base}-linked`
  await createAttendee(request, username)
  await page.goto(pagePath)
  await waitForHydration(page)
  const game = widgetByTitle(page, linkGame.name)

  // the menu loads the users it offers once it opens
  const candidates = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      '/api/gaming/playing/link-candidates',
  )
  const menu = await openPlayerMenu(page, game, machine.player_name)
  await candidates
  // the machine is no one's yet, so there is no link to clear
  await expect(menu.getByTestId('playing-link-clear')).toBeHidden()
  await typeOption(
    menu.getByRole('combobox', { name: de.pages.gaming.playing.linkUser }),
    username,
  )

  await expect(playerChip(game, username)).toBeVisible()
  await expect(playerChip(game, machine.player_name)).toBeHidden()

  await (
    await openPlayerMenu(page, game, username)
  )
    .getByTestId('playing-link-clear')
    .click()

  await expect(playerChip(game, machine.player_name)).toBeVisible()
  await expect(playerChip(game, username)).toBeHidden()
})
