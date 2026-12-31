import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import {
  waitForHydration,
  waitForLiveUpdates,
  waitForLiveUpdatesDown,
} from '../../support/nuxt'
import { blipsOf, chimesOf, countTones } from '../../support/sound'

interface UserEntry {
  id: number
  username: string
}

interface RoomEntry {
  id: number
  name: string | null
}

interface Attendee {
  context: BrowserContext
  page: Page
  username: string
  id: number
}

const labels = de.pages.chat
const pagePath = '/general/chat'
const roomsPath = '/admin/chat-rooms'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isUserEntry = (value: unknown): value is UserEntry =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  typeof value.username === 'string'

const isRoomEntry = (value: unknown): value is RoomEntry =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  (typeof value.name === 'string' || value.name === null)

// The room list answers with the rooms inside an object
const roomsOf = (body: unknown): RoomEntry[] =>
  isRecord(body) && Array.isArray(body.rooms)
    ? body.rooms.filter(isRoomEntry)
    : []

// The tests run in parallel in one environment, so each one only removes what carries its own name: the attendees and
// the rooms start with this. Chat messages and direct messages go with the users and are no admin record.
let base: string
let adminRequest: APIRequestContext
let contexts: BrowserContext[]

test.beforeEach(async () => {
  base = uniqueName('chat')
  adminRequest = await newAdminRequest()
  contexts = []
})

test.afterEach(async () => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the users also when the rooms failed to go
  await removeLeftovers<RoomEntry>(
    adminRequest,
    roomsPath,
    (room) => room.name?.startsWith(base) === true,
    (room) => `${roomsPath}/${room.id}`,
    roomsOf,
  ).finally(() =>
    removeLeftovers<UserEntry>(
      adminRequest,
      '/admin/users',
      (user) => user.username.startsWith(base),
      (user) => `/admin/users/${user.id}`,
    ).finally(() => adminRequest.dispose()),
  )
})

const userIdOf = async (username: string) => {
  const response = await adminRequest.get(apiUrl('/admin/users'))
  expect(response.status()).toBe(200)
  const users: unknown = await response.json()
  const user = Array.isArray(users)
    ? users.filter(isUserEntry).find((entry) => entry.username === username)
    : undefined
  if (!user) {
    throw new Error(`The user ${username} is missing from the user list.`)
  }
  return user.id
}

// An attendee on the chat page, with the live updates connected
const loginAttendee = async (
  browser: Browser,
  suffix: string,
): Promise<Attendee> => {
  const login = await loginAsAttendee(
    browser,
    adminRequest,
    pagePath,
    `${base}-${suffix}`,
  )
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  const id = await userIdOf(login.username)
  return {
    context: login.context,
    page: login.attendee,
    username: login.username,
    id,
  }
}

const createRoom = async (suffix: string) => {
  const response = await adminRequest.post(apiUrl(roomsPath), {
    data: { name: `${base}-${suffix}` },
  })
  expect(response.status()).toBe(200)
  const room: unknown = await response.json()
  if (!isRoomEntry(room)) {
    throw new Error('The created chat room has no id.')
  }
  return room.id
}

const sendMessage = async (
  sender: Attendee,
  conversationId: number,
  body: string,
) => {
  const response = await sender.context.request.post(
    apiUrl(`/general/chat/${conversationId}/messages`),
    { data: { body } },
  )
  expect(response.status()).toBe(200)
}

const conversationRow = (page: Page, conversationId: number) =>
  page.getByTestId(`chat-conversation-${conversationId}`)

// The rows of the direct messages are the ones named after the other person
const directRowOf = (page: Page, partner: Attendee) =>
  page.locator('[data-testid^="chat-conversation-"]').filter({
    hasText: partner.username,
  })

test('a direct message arrives in the other browser without a reload', async ({
  browser,
}) => {
  const sender = await loginAttendee(browser, 'a')
  const receiver = await loginAttendee(browser, 'b')
  const text = `hello ${base}`
  // a flag that a reload of the page would throw away
  await receiver.page.evaluate(() => {
    Reflect.set(globalThis, 'chatE2eNoReload', true)
  })

  await sender.page.getByTestId('chat-add-direct').click()
  await sender.page
    .getByTestId('chat-new-search')
    .getByRole('textbox')
    .fill(receiver.username)
  await sender.page.getByTestId(`chat-new-user-${receiver.id}`).click()
  await sender.page.getByTestId('chat-composer-input').fill(text)
  await sender.page.getByTestId('chat-composer-send').click()
  await expect(sender.page.getByTestId('chat-message-body')).toHaveText(text)

  const row = directRowOf(receiver.page, sender)
  await expect(row).toBeVisible()
  await expect(row.getByTestId('chat-unread-badge')).toBeVisible()
  await row.click()
  await expect(receiver.page.getByTestId('chat-message-body')).toHaveText(text)
  expect(
    await receiver.page.evaluate(
      () => Reflect.get(globalThis, 'chatE2eNoReload') === true,
    ),
  ).toBe(true)
})

test('a mention in the room pings with the chat sound, not the chime', async ({
  browser,
}) => {
  const author = await loginAttendee(browser, 'a')
  const receiver = await loginAttendee(browser, 'b')
  const roomId = await createRoom('room')
  // the party's quiet hours would swallow the ping at night, whenever the test runs
  const preferences = await receiver.context.request.put(
    apiUrl('/profile/notifications'),
    { data: { mutedAreas: [], quietHours: { mode: 'off' } } },
  )
  expect(preferences.status()).toBe(200)
  // the tones are counted on the next load of the page
  await countTones(receiver.context)
  await receiver.page.goto(pagePath)
  await waitForHydration(receiver.page)
  await waitForLiveUpdates(receiver.page)
  // the sound plays only on a page the person has used, so a click on the page comes first; no conversation is open,
  // so nothing is read right away either
  await receiver.page
    .getByRole('heading', { name: labels.sectionRooms })
    .click()

  await sendMessage(author, roomId, 'a message that mentions nobody')
  await sendMessage(author, roomId, `<@${receiver.id}> a message for you`)

  const row = conversationRow(receiver.page, roomId)
  await expect(row.getByTestId('chat-unread-badge')).toContainText('2')
  await expect(row.getByTestId('chat-mention-badge')).toBeVisible()
  // the blip of the mention only, the first message pinged nobody and sounded no chime
  await expect.poll(() => blipsOf(receiver.page)).toBe(1)
  expect(await chimesOf(receiver.page)).toBe(0)
})

// Closes the live updates of the page and keeps them closed, next to the browser's offline mode: that mode alone does
// not end a websocket that is open already
const useLiveUpdatesSwitch = async (page: Page, context: BrowserContext) => {
  const state = { isOffline: false }
  const sockets: WebSocketRoute[] = []
  await page.routeWebSocket(/\/api\/live-updates/, async (socket) => {
    if (state.isOffline) {
      await socket.close()
      return
    }
    socket.connectToServer()
    sockets.push(socket)
  })
  return {
    goOffline: async () => {
      state.isOffline = true
      await context.setOffline(true)
      await Promise.all(sockets.splice(0).map((socket) => socket.close()))
      await waitForLiveUpdatesDown(page)
    },
    goOnline: async () => {
      state.isOffline = false
      await context.setOffline(false)
    },
  }
}

test('a reconnect shows the messages sent while offline', async ({
  browser,
}) => {
  const author = await loginAttendee(browser, 'a')
  const reader = await loginAttendee(browser, 'b')
  const roomId = await createRoom('room')
  const connection = await useLiveUpdatesSwitch(reader.page, reader.context)
  await reader.page.goto(`${pagePath}?c=${roomId}`)
  await waitForHydration(reader.page)
  await waitForLiveUpdates(reader.page)
  const messages = reader.page.getByTestId('chat-message-body')

  await sendMessage(author, roomId, 'before the outage')
  await expect(messages).toHaveText(['before the outage'])

  await connection.goOffline()
  await sendMessage(author, roomId, 'while offline one')
  await sendMessage(author, roomId, 'while offline two')
  await expect(messages).toHaveText(['before the outage'])

  await connection.goOnline()
  await expect(messages).toHaveText(
    ['before the outage', 'while offline one', 'while offline two'],
    // the socket reconnects after its backoff
    { timeout: 30_000 },
  )
})

test('a blocked user cannot open a direct message', async ({ browser }) => {
  const blocked = await loginAttendee(browser, 'a')
  const blocker = await loginAttendee(browser, 'b')
  const block = await blocker.context.request.post(
    apiUrl('/profile/chat-blocks'),
    { data: { userId: blocked.id } },
  )
  expect(block.status()).toBe(200)

  await blocked.page.getByTestId('chat-add-direct').click()
  await blocked.page
    .getByTestId('chat-new-search')
    .getByRole('textbox')
    .fill(blocker.username)
  // the list does not tell who blocked whom, the refusal comes with the pick
  const refusal = blocked.page.waitForResponse(
    (response) =>
      response.url().endsWith('/general/chat/direct') &&
      response.request().method() === 'POST',
  )
  await blocked.page.getByTestId(`chat-new-user-${blocker.id}`).click()
  expect((await refusal).status()).toBe(404)

  await expect(blocked.page.getByTestId('toast')).toBeVisible()
  await expect(directRowOf(blocked.page, blocker)).toHaveCount(0)
  await expect(blocked.page.getByTestId('chat-composer-input')).toHaveCount(0)
  expect(new URL(blocked.page.url()).searchParams.has('c')).toBe(false)
})
