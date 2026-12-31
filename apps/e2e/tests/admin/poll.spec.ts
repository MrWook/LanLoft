import {
  type APIRequestContext,
  type Browser,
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
import de from '../../support/i18n'
import { submitLogin } from '../../support/login'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import { pollCard } from '../../support/poll'

interface PollEntry {
  id: number
  title: string
  items: { id: number; name: string }[]
}

interface PollList {
  polls: PollEntry[]
}

interface UserEntry {
  id: number
  username: string
}

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

const labels = de.pages.poll
const itemLabel = (number: number) =>
  labels.dialog.item.replace('{number}', String(number))
const password = 'E2e-Password-1234!'
let title: string
let username: string
let adminRequest: APIRequestContext

const createPoll = async () => {
  const response = await adminRequest.post(apiUrl('/general/poll'), {
    data: {
      title,
      description: 'created by e2e',
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      multiSelect: false,
      items: ['Quake', 'Unreal'],
    },
  })
  expect(response.status()).toBe(200)
  const { id } = (await response.json()) as { id: number }

  const listResponse = await adminRequest.get(apiUrl('/general/poll'))
  const { polls } = (await listResponse.json()) as PollList
  return polls.find((poll) => poll.id === id)!
}

const voteAsAdmin = async (poll: PollEntry, itemName: string) => {
  const item = poll.items.find((entry) => entry.name === itemName)!
  const response = await adminRequest.post(
    apiUrl(`/general/poll/${poll.id}/vote`),
    { data: { itemIds: [item.id] } },
  )
  expect(response.status()).toBe(200)
}

// An attendee in the user group, which may vote but not manage polls
const loginAsAttendee = async (browser: Browser) => {
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = permissionGroups.find((group) => group.name === 'user')
  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password,
      permissionGroupId: userGroup!.id,
      status: 'active',
    },
  })
  expect(response.status()).toBe(200)

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const attendee = await context.newPage()
  await attendee.goto('/general/poll')
  await waitForHydration(attendee)
  await submitLogin(attendee, username, password)
  await expect(attendee.getByTestId('toast')).toContainText(de.login.success)
  return { context, attendee }
}

const resultOf = (page: Page, itemName: string) =>
  pollCard(page, title).getByTestId('poll-result').filter({ hasText: itemName })

test.beforeEach(async () => {
  title = uniqueName('poll')
  username = uniqueName('voter')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  // the list is no plain array, so this can't use removeLeftovers
  const response = await adminRequest.get(apiUrl('/general/poll'))
  expect(response.status()).toBe(200)
  const { polls } = (await response.json()) as PollList
  for (const poll of polls.filter((entry) => entry.title.startsWith(title))) {
    await adminRequest.delete(apiUrl(`/general/poll/${poll.id}`))
  }
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username === username,
    (user) => `/admin/users/${user.id}`,
  )
  await adminRequest.dispose()
})

test('admin adds a poll, votes, edits, closes and deletes it', async ({
  page,
}) => {
  await page.goto('/general/poll')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.dialog.title).fill(title)
  await dialog.getByLabel(labels.dialog.description).fill('added by e2e')
  await dialog.getByLabel(itemLabel(1)).fill('Quake')
  await dialog.getByLabel(itemLabel(2)).fill('Unreal')
  await dialog.getByRole('button', { name: labels.dialog.addItem }).click()
  await dialog.getByLabel(itemLabel(3)).fill('Doom')
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const card = pollCard(page, title)
  await expect(
    page
      .getByTestId('poll-section-open')
      .getByRole('heading', { name: title, exact: true }),
  ).toBeVisible()
  await expect(card.getByTestId('poll-results')).toBeHidden()

  await card.getByLabel('Unreal').check()
  await card.getByTestId('poll-vote').click()

  await expect(page.getByTestId('toast')).toContainText(
    labels.voteMessage.success,
  )
  await expect(card.getByTestId('poll-voted')).toBeVisible()
  await expect(card.getByTestId('poll-option')).toHaveCount(0)
  await expect(resultOf(page, 'Unreal')).toContainText('1 ·')
  await expect(
    resultOf(page, 'Unreal').getByTestId('poll-result-own-vote'),
  ).toBeVisible()

  await card.getByTestId('button-edit').click()
  await expect(dialog.getByLabel(labels.dialog.title)).toHaveValue(title)
  // switching between single and multiple choice would not fit the vote
  await expect(dialog.getByLabel(labels.dialog.multiSelect)).toBeDisabled()
  await dialog.getByLabel(itemLabel(3)).fill('Doom 3')
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(resultOf(page, 'Doom 3')).toContainText('0 ·')
  // the renamed item keeps its id, so the vote stays
  await expect(resultOf(page, 'Unreal')).toContainText('1 ·')

  await card.getByTestId('button-close-poll').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: labels.closeDialog.confirm })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    labels.closeMessage.success,
  )
  await expect(
    page
      .getByTestId('poll-section-closed')
      .getByRole('heading', { name: title, exact: true }),
  ).toBeVisible()
  await expect(card.getByTestId('button-close-poll')).toBeHidden()

  await card.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(card).toBeHidden()
})

test('an attendee votes once and sees the results come in live', async ({
  browser,
}) => {
  const poll = await createPoll()
  const { context, attendee } = await loginAsAttendee(browser)
  await waitForLiveUpdates(attendee)
  const card = pollCard(attendee, title)

  // an attendee may vote, but not manage the polls
  await expect(card.getByTestId('button-edit')).toHaveCount(0)
  await expect(card.getByTestId('button-close-poll')).toHaveCount(0)
  await expect(card.getByTestId('button-delete')).toHaveCount(0)
  await expect(card.getByTestId('poll-results-after-vote')).toBeVisible()
  await expect(card.getByTestId('poll-results')).toBeHidden()

  await card.getByLabel('Quake').check()
  await card.getByTestId('poll-vote').click()

  await expect(attendee.getByTestId('toast')).toContainText(
    labels.voteMessage.success,
  )
  await expect(resultOf(attendee, 'Quake')).toContainText('1 ·')
  await expect(resultOf(attendee, 'Unreal')).toContainText('0 ·')

  await voteAsAdmin(poll, 'Unreal')

  await expect(resultOf(attendee, 'Unreal')).toContainText('1 ·')

  // a vote is final, the server refuses a second one
  const response = await context.request.post(
    apiUrl(`/general/poll/${poll.id}/vote`),
    { data: { itemIds: [poll.items[1].id] } },
  )
  expect(response.status()).toBe(400)
  expect(((await response.json()) as { code: string }).code).toBe(
    'pollAlreadyVoted',
  )
  await attendee.reload()
  await waitForHydration(attendee)
  await expect(card.getByTestId('poll-voted')).toBeVisible()
  await expect(card.getByTestId('poll-option')).toHaveCount(0)
  await context.close()
})

test('a visitor sees the results only once the poll is closed', async ({
  browser,
}) => {
  const poll = await createPoll()
  await voteAsAdmin(poll, 'Quake')
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await context.newPage()
  await visitor.goto('/general/poll')
  await waitForHydration(visitor)
  await waitForLiveUpdates(visitor)
  const card = pollCard(visitor, title)

  await expect(card.getByTestId('poll-vote-hint')).toHaveText(
    labels.loginToVote,
  )
  await expect(card.getByTestId('poll-option')).toHaveCount(0)
  await expect(card.getByTestId('poll-results')).toBeHidden()

  const response = await adminRequest.put(
    apiUrl(`/general/poll/${poll.id}/close`),
  )
  expect(response.status()).toBe(200)

  await expect(
    visitor
      .getByTestId('poll-section-closed')
      .getByRole('heading', { name: title, exact: true }),
  ).toBeVisible()
  await expect(resultOf(visitor, 'Quake')).toContainText('1 ·')
  await expect(card.getByTestId('poll-vote-hint')).toBeHidden()
  await context.close()
})
