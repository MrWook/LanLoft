import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'
import { newAdminRequest, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import {
  createGameSearch,
  gameSearchCard,
  gameSearchPath,
  joinGameSearch,
} from '../../support/gameSearch'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { typeOption } from '../../support/vuetify'

interface GameSearchEntry {
  id: number
  note: string
}

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.gameSearch
const pagePath = '/gaming/gameSearch'
// a game of the seeded catalog
const game = 'Counter-Strike 2'
const playersLabel = (count: number, max: number) =>
  labels.players.replace('{count}', String(count)).replace('{max}', String(max))

// The tests run in parallel in one environment, so each one only removes what carries its own name: the attendees are
// called like this with a suffix, the note of their search with another one, so that a card found by its note is never
// one that only lists an attendee
let base: string
let note: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('game-search')
  note = `${base}-note`
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the users also when the searches failed, deleting a user deletes their searches as well
  await removeLeftovers<GameSearchEntry>(
    adminRequest,
    gameSearchPath,
    (search) => search.note.startsWith(base),
    (search) => `${gameSearchPath}/${search.id}`,
  ).finally(() =>
    removeLeftovers<UserEntry>(
      adminRequest,
      '/admin/users',
      (user) => user.username.startsWith(base),
      (user) => `/admin/users/${user.id}`,
    ).finally(() => adminRequest.dispose()),
  )
})

// An attendee on the game search page, which takes changes by the live update from now on
const loginAttendee = async (browser: Browser, suffix: string) => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    pagePath,
    `${base}-${suffix}`,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

const playerOf = (card: Locator, username: string) =>
  card.getByTestId('game-search-player').filter({ hasText: username })

// Fills the post dialog with a game of the catalog and a note
const fillPostDialog = async (page: Page, postNote: string) => {
  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await typeOption(
    dialog.getByRole('combobox', { name: labels.dialog.game }),
    game,
  )
  await dialog.getByLabel(labels.dialog.note, { exact: true }).fill(postNote)
  return dialog
}

test('an attendee posts a search and another one joins it live until it is full', async ({
  browser,
  page,
}) => {
  const creator = await loginAttendee(browser, 'a')
  const player = await loginAttendee(browser, 'b')

  const dialog = await fillPostDialog(creator.attendee, note)
  await dialog.getByLabel(labels.dialog.maxPlayers, { exact: true }).fill('2')
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(creator.attendee.getByTestId('toast')).toContainText(
    labels.messages.create.success,
  )
  await expect(dialog).toHaveCount(0)
  const ownCard = gameSearchCard(creator.attendee, note)
  await expect(ownCard.getByTestId('game-search-players-count')).toHaveText(
    playersLabel(1, 2),
  )

  // the player's page has been open since before the search was posted
  const card = gameSearchCard(player.attendee, note)
  await expect(card.getByTestId('widget-header-text')).toHaveText(game)
  await expect(card.getByTestId('game-search-status')).toHaveText(
    labels.status.open,
  )
  await card.getByTestId('game-search-join').click()
  await expect(player.attendee.getByTestId('toast')).toContainText(
    labels.messages.join.success,
  )

  await expect(playerOf(ownCard, player.username)).toBeVisible()
  await expect(ownCard.getByTestId('game-search-players-count')).toHaveText(
    playersLabel(2, 2),
  )
  await expect(ownCard.getByTestId('game-search-full')).toHaveText(labels.full)

  await page.goto(pagePath)
  await waitForHydration(page)
  const adminCard = gameSearchCard(page, note)
  await expect(adminCard.getByTestId('game-search-full')).toHaveText(
    labels.full,
  )
  // the admin may join and remove any search, a full one takes nobody in
  await expect(adminCard.getByTestId('game-search-remove')).toBeVisible()
  await expect(adminCard.getByTestId('game-search-join')).toHaveCount(0)
})

test('the creator starts, reopens and finishes a search while a player follows it live', async ({
  browser,
}) => {
  const creator = await loginAttendee(browser, 'a')
  const player = await loginAttendee(browser, 'b')
  const id = await createGameSearch(creator.context.request, {
    gameName: game,
    note,
    maxPlayers: 2,
  })
  await joinGameSearch(player.context.request, id)

  // both pages have been open since before the search was posted
  const ownCard = gameSearchCard(creator.attendee, note)
  const card = gameSearchCard(player.attendee, note)
  await expect(playerOf(ownCard, player.username)).toBeVisible()
  await expect(card.getByTestId('game-search-leave')).toBeVisible()

  await ownCard.getByTestId('game-search-start').click()
  await expect(card.getByTestId('game-search-status')).toHaveText(
    labels.status.running,
  )

  // a player leaves a running search as well
  await card.getByTestId('game-search-leave').click()
  await expect(card.getByTestId('game-search-leave')).toHaveCount(0)
  await expect(playerOf(ownCard, player.username)).toHaveCount(0)

  // reopened, the search looks for a replacement
  await ownCard.getByTestId('game-search-reopen').click()
  await expect(card.getByTestId('game-search-status')).toHaveText(
    labels.status.open,
  )
  await expect(card.getByTestId('game-search-join')).toBeVisible()

  // an open search is cancelled, a running one finished, so it starts again first
  await ownCard.getByTestId('game-search-start').click()
  await expect(card.getByTestId('game-search-status')).toHaveText(
    labels.status.running,
  )
  await ownCard.getByTestId('game-search-finish').click()
  await expect(card).toHaveCount(0)
  await expect(ownCard).toHaveCount(0)
})

test('the creator cannot leave their search, posts no second one and cancels it', async ({
  browser,
}) => {
  const { attendee, context } = await loginAttendee(browser, 'a')
  await createGameSearch(context.request, {
    gameName: game,
    note,
    maxPlayers: 4,
  })

  // the search comes in by the live update
  const card = gameSearchCard(attendee, note)
  await expect(card.getByTestId('game-search-start')).toBeVisible()
  await expect(card.getByTestId('game-search-creator')).toBeVisible()
  await expect(card.getByTestId('game-search-leave')).toHaveCount(0)

  // the backend would refuse a second search, so the page offers none and says why
  await expect(attendee.getByTestId('dialog-open-add')).toHaveCount(0)
  await expect(attendee.getByTestId('game-search-own-hint')).toHaveText(
    labels.ownSearchHint,
  )

  // cancelling ends the search for the others as well, so it asks first
  await card.getByTestId('game-search-cancel').click()
  const confirm = attendee.getByRole('dialog')
  await expect(confirm.getByTestId('dialog-confirm-text')).toHaveText(
    labels.confirmCancel.replace('{game}', game),
  )
  await confirm
    .getByRole('button', { name: labels.actions.cancel, exact: true })
    .click()
  await expect(card).toHaveCount(0)
})

test("the admin removes an attendee's search", async ({ browser, page }) => {
  const { context } = await loginAttendee(browser, 'a')
  await createGameSearch(context.request, {
    gameName: game,
    note,
    maxPlayers: 4,
  })

  await page.goto(pagePath)
  await waitForHydration(page)
  const card = gameSearchCard(page, note)
  await card.getByTestId('game-search-remove').click()
  const confirm = page.getByRole('dialog')
  // the question names whose search for which game goes, the attendee has no nickname
  await expect(confirm.getByTestId('dialog-confirm-text')).toHaveText(
    labels.confirmRemove
      .replace('{creator}', `${base}-a`)
      .replace('{game}', game),
  )
  await confirm
    .getByRole('button', { name: labels.actions.remove, exact: true })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    labels.messages.remove.success,
  )
  await expect(card).toHaveCount(0)
})
