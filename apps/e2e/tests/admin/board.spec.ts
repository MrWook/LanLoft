import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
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
import { waitForLiveUpdates } from '../../support/nuxt'
import { selectOption } from '../../support/vuetify'

interface BoardPostEntry {
  id: number
  title: string
}

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.board
const pagePath = '/general/board'

// The tests run in parallel in one environment, so each one only removes what carries its own name: the attendees
// and the titles of their posts start with it
let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('board')
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the users also when the posts failed, deleting a user deletes their posts as well
  await removeLeftovers<BoardPostEntry>(
    adminRequest,
    pagePath,
    (post) => post.title.startsWith(base),
    (post) => `${pagePath}/${post.id}`,
    (body) => (body as { posts: BoardPostEntry[] }).posts,
  ).finally(() =>
    removeLeftovers<UserEntry>(
      adminRequest,
      '/admin/users',
      (user) => user.username.startsWith(base),
      (user) => `/admin/users/${user.id}`,
    ).finally(() => adminRequest.dispose()),
  )
})

// An attendee on the board, which takes changes by the live update from now on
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

const createPost = async (
  request: APIRequestContext,
  data: { kind: string; title: string; body: string },
) => {
  const response = await request.post(apiUrl(pagePath), { data })
  expect(response.status()).toBe(200)
}

// A post's widget carries the test id board-post in place of layout-widget, so widgetByTitle can't find it
const postByTitle = (page: Page, title: string) =>
  page.getByTestId('board-post').filter({
    has: page.getByTestId('widget-header-text').getByText(title, {
      exact: true,
    }),
  })

test('an attendee posts, edits and deletes their post while another one only reads it', async ({
  browser,
}) => {
  const author = await loginAttendee(browser, 'a')
  const reader = await loginAttendee(browser, 'b')
  const title = `${base}-keys`
  const page = author.attendee

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await selectOption(dialog, labels.dialog.kind, labels.kinds.lost)
  await dialog.getByLabel(labels.dialog.title, { exact: true }).fill(title)
  await dialog
    .getByLabel(labels.dialog.body, { exact: true })
    .fill('A bunch of keys with a red tag')
  await dialog.getByRole('button', { name: de.form.submit }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await expect(dialog).toHaveCount(0)

  const ownPost = postByTitle(page, title)
  await expect(ownPost.getByTestId('board-kind-chip')).toHaveText(
    labels.kinds.lost,
  )
  await expect(ownPost.getByTestId('board-post-body')).toHaveText(
    'A bunch of keys with a red tag',
  )

  // the other attendee gets the post by the live update and may not change it
  const othersPost = postByTitle(reader.attendee, title)
  await expect(othersPost.getByTestId('board-post-body')).toBeVisible()
  await expect(othersPost.getByTestId('button-edit')).toHaveCount(0)
  await expect(othersPost.getByTestId('button-delete')).toHaveCount(0)

  // marked as done, the post stays for everyone with a chip
  await ownPost.getByTestId('button-edit').click()
  await expect(dialog).toContainText(labels.dialog.editHeader)
  await dialog.getByLabel(labels.dialog.resolved).check()
  await dialog.getByRole('button', { name: de.form.edit }).click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(othersPost.getByTestId('board-resolved-chip')).toHaveText(
    labels.resolved,
  )

  await ownPost.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()
  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(ownPost).toHaveCount(0)
  await expect(othersPost).toHaveCount(0)
})

test('an attendee asks to borrow a thing, its owner lends it out and takes it back', async ({
  browser,
}) => {
  const owner = await loginAttendee(browser, 'a')
  const borrower = await loginAttendee(browser, 'b')
  const title = `${base}-adapter`
  await createPost(owner.context.request, {
    kind: 'lend',
    title,
    body: 'HDMI to DisplayPort',
  })

  // both pages have been open since before the post was made
  const borrowersPost = postByTitle(borrower.attendee, title)
  await expect(borrowersPost.getByTestId('board-lend')).toHaveCount(0)
  await borrowersPost.getByTestId('board-borrow-request').click()
  await expect(borrower.attendee.getByTestId('toast')).toContainText(
    labels.messages.borrowRequest.success,
  )

  const ownersPost = postByTitle(owner.attendee, title)
  await expect(ownersPost.getByTestId('board-borrow-request')).toHaveCount(0)
  await ownersPost.getByTestId('board-lend').click()
  const dialog = owner.attendee.getByRole('dialog')
  await selectOption(dialog, labels.lendDialog.borrower, borrower.username)
  await dialog
    .getByRole('button', { name: labels.lendDialog.submit, exact: true })
    .click()
  await expect(owner.attendee.getByTestId('toast')).toContainText(
    labels.messages.lend.success,
  )

  await expect(ownersPost.getByTestId('board-lent')).toContainText(
    borrower.username,
  )
  await expect(
    owner.attendee.getByTestId('board-loans-lent').getByText(title),
  ).toBeVisible()
  // the borrower sees the loan live, and asks no more for what they already have
  await expect(
    borrower.attendee.getByTestId('board-loans-borrowed').getByText(title),
  ).toBeVisible()
  await expect(borrowersPost.getByTestId('board-borrow-request')).toHaveCount(0)

  // returning asks first, naming the post
  await ownersPost.getByTestId('board-return').click()
  const returnDialog = owner.attendee.getByRole('dialog')
  await expect(returnDialog.getByTestId('dialog-confirm-text')).toContainText(
    title,
  )
  await returnDialog
    .getByRole('button', { name: labels.returned, exact: true })
    .click()
  await expect(owner.attendee.getByTestId('toast')).toContainText(
    labels.messages.returned.success,
  )
  await expect(ownersPost.getByTestId('board-lent')).toHaveCount(0)
  await expect(ownersPost.getByTestId('board-lend')).toBeVisible()
  await expect(borrower.attendee.getByTestId('board-loans')).toHaveCount(0)
})

test('the kind filter shows only the posts of one kind', async ({
  browser,
}) => {
  const { attendee, context } = await loginAttendee(browser, 'a')
  const lostTitle = `${base}-lost`
  const foundTitle = `${base}-found`
  await createPost(context.request, {
    kind: 'lost',
    title: lostTitle,
    body: '',
  })
  await createPost(context.request, {
    kind: 'found',
    title: foundTitle,
    body: '',
  })
  await expect(postByTitle(attendee, lostTitle)).toBeVisible()
  await expect(postByTitle(attendee, foundTitle)).toBeVisible()

  await attendee.getByTestId('board-filter-found').click()
  await expect(postByTitle(attendee, foundTitle)).toBeVisible()
  await expect(postByTitle(attendee, lostTitle)).toHaveCount(0)

  await attendee.getByTestId('board-filter-all').click()
  await expect(postByTitle(attendee, lostTitle)).toBeVisible()
})
