import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq, isNotNull, inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { toTokenTime } from '../../../fastify/plugins/authenticate/passwordChangedAt'
import { getSessionEpoch } from '../../../fastify/plugins/authenticate/sessionEpoch'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import buildBaseSet from '../buildBaseSet'
import SimulationClient from '../SimulationClient'
import type { SimUser } from '../simulatedUsers'
import { SIMULATION_ACTIONS } from './index'
import board from './board'
import chat from './chat'
import checkIn from './checkIn'
import duty, { rememberSimShift, SIM_DUTY_TITLES } from './duty'
import dutySwap from './dutySwap'
import { SIM_FEEDBACK } from './feedback'
import gameServer from './gameServer'
import poll from './poll'
import timetable, { SIM_TIMETABLE_TITLES } from './timetable'
import foodRun from './foodRun'
import handleOrder from './handleOrder'
import order, { SIM_OPEN_ORDERS_MAX } from './order'
import tournament, { SIM_TOURNAMENT_PREFIX } from './tournament'
import type { ActionContext, ActionResult } from './types'
import createServer from '~/src/createServer'
import BoardPostsRepository from '~/src/db/repository/BoardPosts'
import DutyShiftsRepository from '~/src/db/repository/DutyShifts'
import FeedbackRepository from '~/src/db/repository/Feedback'
import MenuRepository from '~/src/db/repository/Menu'
import OrdersRepository from '~/src/db/repository/Orders'
import PollRepository from '~/src/db/repository/Poll'
import TimetableRepository from '~/src/db/repository/Timetable'
import UsersRepository from '~/src/db/repository/Users'
import TournamentRepository from '~/src/db/repository/Tournament'
import chatConversationsTable from '~/src/db/schema/chat/chatConversations'
import chatMembersTable from '~/src/db/schema/chat/chatMembers'
import chatMentionsTable from '~/src/db/schema/chat/chatMentions'
import chatMessagesTable from '~/src/db/schema/chat/chatMessages'
import foodRunLinesTable from '~/src/db/schema/foodRuns/foodRunLines'
import foodRunMenuItemsTable from '~/src/db/schema/foodRuns/foodRunMenuItems'
import gameServersTable from '~/src/db/schema/gameServers'
import gameServersInfoTable from '~/src/db/schema/gameServersInfo'
import gameServerStatusEventsTable from '~/src/db/schema/gameServerStatusEvents'
import usersTable from '~/src/db/schema/users'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

// Mulberry32, so every run of the spec makes the same choices
const seededRandom = (seed: number) => {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const isServerError = (result: ActionResult) =>
  typeof result === 'object' && result.statusCode >= 500

// The server runs on a database of its own, since the actions fill whole tables. The tests share the party they build,
// so the one that deletes a staff user comes last.
describe('simulation actions', () => {
  let isolated: IsolatedDatabase
  let fastify: FastifyInstance
  let context: ActionContext
  let users: SimUser[]

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    vi.stubEnv('APP_MYSQL_DATABASE', isolated.name)
    fastify = await createServer()
    const client = new SimulationClient(fastify)
    users = await buildBaseSet(fastify, client)
    context = { fastify, client, users, random: seededRandom(42) }
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await fastify.close()
    vi.unstubAllEnvs()
    await isolated.stop()
  })

  it('each action runs 30 times without an answer of 500 or more', async () => {
    const resultsByAction = new Map<string, ActionResult[]>()
    for (const action of SIMULATION_ACTIONS) {
      const results: ActionResult[] = []
      for (let call = 0; call < 30; call++) {
        results.push(await action.run(context))
      }
      resultsByAction.set(action.name, results)
    }

    for (const [name, results] of resultsByAction) {
      expect(results.filter(isServerError), name).toEqual([])
    }
    const multiStep = ['announcement', 'tournament', 'foodRun']
    for (const [name, results] of resultsByAction) {
      if (!multiStep.includes(name)) {
        expect(results, name).toContain('done')
      }
    }
  }, 120_000)

  it('the tournament action plays a tournament to a finished state within 400 calls', async () => {
    const tournaments = new TournamentRepository(fastify.db)
    const isFinished = async () => {
      const all = await tournaments.findAll(true)
      return all.some(
        (entry) =>
          entry.name.startsWith(SIM_TOURNAMENT_PREFIX) &&
          entry.status === TournamentStatus.DONE,
      )
    }

    let finished = false
    for (let call = 0; call < 400 && !finished; call++) {
      const result = await tournament.run(context)
      expect(isServerError(result)).toBe(false)
      finished = await isFinished()
    }

    expect(finished).toBe(true)
  }, 120_000)

  it('the foodRun action lets a joiner add a dish to the menu and order it', async () => {
    const findAddedDishes = async () =>
      await fastify.db
        .select()
        .from(foodRunMenuItemsTable)
        .where(isNotNull(foodRunMenuItemsTable.addedByUserId))

    // Its own random, so the choices of the tests after it do not depend on how many calls this one needed
    const ownContext = { ...context, random: seededRandom(7) }
    let added = await findAddedDishes()
    for (let call = 0; call < 300 && added.length === 0; call++) {
      const result = await foodRun.run(ownContext)
      expect(isServerError(result)).toBe(false)
      added = await findAddedDishes()
    }

    expect(added.length).toBeGreaterThan(0)
    const [dish] = added
    const ordered = await fastify.db
      .select()
      .from(foodRunLinesTable)
      .where(eq(foodRunLinesTable.menuItemId, dish.id))
    expect(ordered).toContainEqual(
      expect.objectContaining({
        foodRunId: dish.foodRunId,
        userId: dish.addedByUserId,
      }),
    )
  }, 120_000)

  it('the order action stops at the cap of open orders, and handleOrder finishes them', async () => {
    const orders = new OrdersRepository(fastify.db)
    const ids = users.map((user) => user.id)
    const ownContext = { ...context, random: seededRandom(11) }
    for (let call = 0; call < 3 * SIM_OPEN_ORDERS_MAX; call++) {
      const result = await order.run(ownContext)
      expect(isServerError(result)).toBe(false)
    }

    const open = await orders.findOpenOfUsers(ids)
    expect(open.length).toBeGreaterThan(0)
    expect(open.length).toBeLessThanOrEqual(SIM_OPEN_ORDERS_MAX)

    // every run moves one order a step on, and an order takes three: ready, paid, handed over
    for (let call = 0; call < 3 * SIM_OPEN_ORDERS_MAX; call++) {
      const result = await handleOrder.run(ownContext)
      expect(isServerError(result)).toBe(false)
    }
    expect(await orders.findOpenOfUsers(ids)).toEqual([])
  }, 120_000)

  it('the poll action leaves a real poll with the title of its own alone', async () => {
    const expires = new Date(Date.now() + 3_600_000)
    const foreign = await new PollRepository(fastify.db).create(
      {
        title: 'What should we order for dinner?',
        description: '',
        expires,
        createdAt: new Date(),
        multiSelect: false,
      },
      ['Pizza', 'Burgers'],
    )

    for (let call = 0; call < 40; call++) {
      await poll.run(context)
    }

    const polls = await new PollRepository(fastify.db).findAllWithResults(null)
    const untouched = polls.find((entry) => entry.id === foreign.id)
    expect(untouched?.voters).toBe(0)
    expect(untouched?.expires.getTime()).toBeGreaterThan(Date.now())
  })

  it('checkIn skips when every attendee is checked in', async () => {
    for (let call = 0; call < 60; call++) {
      const result = await checkIn.run(context)
      if (result === 'skipped') {
        break
      }
    }

    const result = await checkIn.run(context)

    expect(result).toBe('skipped')
    const attendees = users.filter((user) => user.role === 'attendee')
    const all = await new UsersRepository(fastify.db).findAll()
    const unchecked = all.filter(
      (row) =>
        attendees.some((attendee) => attendee.id === row.id) &&
        row.checkedInAt === null,
    )
    expect(unchecked).toEqual([])
  })

  it('the board action resolves posts and leaves a real post alone', async () => {
    const admin = await new UsersRepository(fastify.db).findByUsername('admin')
    if (!admin) {
      throw new Error('the seeded admin is missing')
    }
    const boardPosts = new BoardPostsRepository(fastify.db)
    const realId = await boardPosts.create(admin.id, {
      kind: BoardPostKind.LOST,
      title: 'Real hoodie',
      body: null,
      createdAt: new Date(),
    })

    for (let call = 0; call < 80; call++) {
      const result = await board.run(context)
      expect(isServerError(result)).toBe(false)
    }

    const posts = await boardPosts.findVisible(new Date())
    const real = posts.find((entry) => entry.id === realId)
    expect(real?.resolvedAt).toBeNull()
    expect(real?.borrowerId).toBeNull()
    const simulated = posts.filter((entry) => entry.id !== realId)
    expect(simulated.some((entry) => entry.resolvedAt !== null)).toBe(true)
    // a lend post was lent out or went through the whole cycle to resolved
    expect(
      simulated.some(
        (entry) =>
          entry.kind === BoardPostKind.LEND &&
          (entry.borrowerId !== null || entry.resolvedAt !== null),
      ),
    ).toBe(true)
  }, 120_000)

  it('the timetable action keeps entries ahead and leaves a real one alone', async () => {
    const timetableEntries = new TimetableRepository(fastify.db)
    // the column keeps whole seconds
    const wholeSecond = Math.floor(Date.now() / 1000) * 1000
    const start = new Date(wholeSecond + 30 * 60_000)
    const end = new Date(wholeSecond + 60 * 60_000)
    const { id: realId } = await timetableEntries.create({
      title: SIM_TIMETABLE_TITLES[0],
      details: '',
      start,
      end,
    })

    // Its own random, so the draws of the tests before it do not decide how many entries it makes
    const ownContext = { ...context, random: seededRandom(42) }
    for (let call = 0; call < 30; call++) {
      const result = await timetable.run(ownContext)
      expect(isServerError(result)).toBe(false)
    }

    const entries = await timetableEntries.findAll()
    const simulated = entries.filter(
      (entry) =>
        entry.id !== realId &&
        SIM_TIMETABLE_TITLES.includes(entry.title) &&
        entry.end > new Date(),
    )
    // The action keeps three entries ahead, or fewer once their chain reaches the horizon of two hours, which two long
    // ones of the 30 to 90 minutes already do
    const chainEnd = Math.max(...simulated.map((entry) => entry.end.getTime()))
    expect(
      simulated.length >= 3 || chainEnd >= Date.now() + 2 * 3_600_000 - 60_000,
    ).toBe(true)
    expect(simulated.length).toBeLessThanOrEqual(4)
    expect(
      simulated.every(
        (entry) => entry.start.getTime() < Date.now() + 2 * 3_600_000,
      ),
    ).toBe(true)
    const real = entries.find((entry) => entry.id === realId)
    expect(real?.start).toEqual(start)
    expect(real?.end).toEqual(end)
  }, 120_000)

  it('the duty action keeps a shift running and a next one', async () => {
    const shifts = new DutyShiftsRepository(fastify.db)
    // the column keeps whole seconds
    const wholeSecond = Math.floor(Date.now() / 1000) * 1000
    const realId = await shifts.create({
      title: SIM_DUTY_TITLES[0],
      userId: null,
      start: new Date(wholeSecond),
      end: new Date(wholeSecond + 2 * 3_600_000),
      note: null,
    })

    for (let call = 0; call < 30; call++) {
      const result = await duty.run(context)
      expect(isServerError(result)).toBe(false)
    }

    const { running, next } = await shifts.findRunningAndNext(new Date())
    expect(
      running.some(
        (shift) => shift.id !== realId && SIM_DUTY_TITLES.includes(shift.title),
      ),
    ).toBe(true)
    expect(next).not.toBeNull()
    expect(next?.id).not.toBe(realId)
    const live = (await shifts.findAll()).filter(
      (shift) =>
        shift.id !== realId &&
        SIM_DUTY_TITLES.includes(shift.title) &&
        shift.end > new Date(),
    )
    expect(live.length).toBeLessThanOrEqual(3)
    const real = (await shifts.findAll()).find((shift) => shift.id === realId)
    expect(real?.userId).toBeNull()
  }, 120_000)

  // An admin deleted the running shift, so the chain starts later than now: a shift behind it never ran, and every
  // run appended another one
  it('the duty action stays inside the horizon when its chain has a gap', async () => {
    const shifts = new DutyShiftsRepository(fastify.db)
    const isLiveSimTitle = (shift: { title: string; end: Date }) =>
      SIM_DUTY_TITLES.includes(shift.title) && shift.end > new Date()
    for (const shift of (await shifts.findAll()).filter(isLiveSimTitle)) {
      await shifts.remove(shift.id)
    }
    // the column keeps whole seconds
    const start = new Date(Math.floor(Date.now() / 1000) * 1000 + 30 * 60_000)
    const id = await shifts.create({
      title: SIM_DUTY_TITLES[2],
      userId: null,
      start,
      end: new Date(start.getTime() + 70 * 60_000),
      note: null,
    })
    rememberSimShift(id)

    for (let call = 0; call < 30; call++) {
      const result = await duty.run(context)
      expect(isServerError(result)).toBe(false)
    }

    const live = (await shifts.findAll()).filter(isLiveSimTitle)
    expect(live.length).toBeLessThanOrEqual(2)
    expect(
      live.every((shift) => shift.start.getTime() < Date.now() + 2 * 3_600_000),
    ).toBe(true)
  }, 120_000)

  it('the duty swap action offers a held shift and another user takes it', async () => {
    const shifts = new DutyShiftsRepository(fastify.db)
    const holder = users.find((user) => user.role === 'attendee')!
    // the column keeps whole seconds
    const start = new Date(Math.floor(Date.now() / 1000) * 1000 + 3_600_000)
    const id = await shifts.create({
      title: SIM_DUTY_TITLES[1],
      userId: holder.id,
      start,
      end: new Date(start.getTime() + 3_600_000),
      note: null,
    })
    rememberSimShift(id)

    let isOffered = false
    let row = await shifts.findById(id)
    for (let call = 0; call < 40 && row?.userId === holder.id; call++) {
      const result = await dutySwap.run(context)
      expect(isServerError(result)).toBe(false)
      row = await shifts.findById(id)
      isOffered ||= row?.offeredAt != null
    }

    expect(isOffered).toBe(true)
    expect(row?.userId).not.toBe(holder.id)
    expect(row?.offeredAt).toBeNull()
  }, 120_000)

  // An admin handed a simulated shift to a real user, who offered it: the simulation leaves it alone, and the refusals
  // of a race (409) count as skips
  it('the duty swap action never takes a shift a real user holds', async () => {
    const shifts = new DutyShiftsRepository(fastify.db)
    const admin = await new UsersRepository(fastify.db).findByUsername('admin')
    if (!admin) {
      throw new Error('the seeded admin is missing')
    }
    // the column keeps whole seconds
    const start = new Date(Math.floor(Date.now() / 1000) * 1000 + 3_600_000)
    const id = await shifts.create({
      title: SIM_DUTY_TITLES[3],
      userId: admin.id,
      start,
      end: new Date(start.getTime() + 3_600_000),
      note: null,
    })
    rememberSimShift(id)
    await shifts.offer(id, admin.id, new Date())

    for (let call = 0; call < 40; call++) {
      const result = await dutySwap.run(context)
      expect(result).not.toEqual({ statusCode: 409 })
      expect(isServerError(result)).toBe(false)
    }

    const row = await shifts.findById(id)
    expect(row?.userId).toBe(admin.id)
    expect(row?.offeredAt).not.toBeNull()
  }, 120_000)

  it('the feedback action sends feedback', async () => {
    // The test of 30 runs used up the limit of 30 a minute for the one inject IP, so this one sends nothing more.
    const rows = await new FeedbackRepository(fastify.db).findAll()

    const simulated = rows.filter(
      (row) => row.feedback !== null && SIM_FEEDBACK.includes(row.feedback),
    )
    expect(simulated.length).toBeGreaterThan(0)
    expect(simulated.some((row) => row.username === '')).toBe(true)
    expect(simulated.some((row) => row.username !== '')).toBe(true)
    expect(
      simulated.some(
        (row) => row.ratingFood !== null || row.ratingOverall !== null,
      ),
    ).toBe(true)
  })

  it('gameServer reports every simulated server and fills their history', async () => {
    const readServers = async () =>
      await fastify.db
        .select()
        .from(gameServersTable)
        .leftJoin(
          gameServersInfoTable,
          eq(gameServersTable.id, gameServersInfoTable.serverId),
        )
    const before = await readServers()
    const realInfoBefore = before
      .filter((row) => !row.gameServers.isSimulated)
      .map((row) => row.gameServerInfo)

    for (let call = 0; call < 20; call++) {
      expect(await gameServer.run(context)).toBe('done')
    }

    const rows = await readServers()
    const simulated = rows.filter((row) => row.gameServers.isSimulated)
    expect(simulated.length).toBeGreaterThan(0)
    const names = new Set(
      (await new UsersRepository(fastify.db).findAll())
        .filter((user) => user.isSimulated)
        .flatMap((user) => [user.username, user.nickname]),
    )
    for (const { gameServerInfo: info } of simulated) {
      expect(info).not.toBeNull()
      const players = JSON.parse(info?.players ?? '[]') as { name: string }[]
      expect(players.length).toBeLessThanOrEqual(info?.maxPlayers ?? 0)
      for (const player of players) {
        expect(names.has(player.name)).toBe(true)
      }
    }
    expect(
      rows
        .filter((row) => !row.gameServers.isSimulated)
        .map((row) => row.gameServerInfo),
    ).toEqual(realInfoBefore)
    const events = await fastify.db.select().from(gameServerStatusEventsTable)
    expect(events.length).toBeGreaterThan(0)
  }, 60_000)

  it('gameServer skips without simulated servers', async () => {
    const servers = await fastify.db
      .select()
      .from(gameServersTable)
      .where(eq(gameServersTable.isSimulated, true))
    await fastify.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.isSimulated, true))
    try {
      expect(await gameServer.run(context)).toBe('skipped')
    } finally {
      await fastify.db.insert(gameServersTable).values(servers)
    }
  })

  it('chat fills a chat room and involves only simulated users', async () => {
    for (let call = 0; call < 80; call++) {
      const result = await chat.run(context)
      expect(isServerError(result)).toBe(false)
    }

    const simIds = new Set(users.map((user) => user.id))
    const conversations = await fastify.db.select().from(chatConversationsTable)
    const messages = await fastify.db.select().from(chatMessagesTable)
    const general = conversations.find((row) => row.name === 'general')
    expect(
      messages.filter((message) => message.conversationId === general?.id)
        .length,
    ).toBeGreaterThan(0)
    const mentions = await fastify.db.select().from(chatMentionsTable)
    expect(mentions.length).toBeGreaterThan(0)
    for (const mention of mentions) {
      expect(simIds.has(mention.userId)).toBe(true)
    }
    const authors = new Map(
      messages.map((message) => [message.id, message.authorId]),
    )
    const replies = messages.filter((message) => message.replyToMessageId)
    expect(replies.length).toBeGreaterThan(0)
    for (const reply of replies) {
      expect(simIds.has(authors.get(reply.replyToMessageId ?? 0) ?? 0)).toBe(
        true,
      )
    }
    const privateIds = conversations
      .filter((row) => row.kind !== ChatConversationKind.ROOM)
      .map((row) => row.id)
    expect(
      conversations.some((row) => row.kind === ChatConversationKind.DIRECT),
    ).toBe(true)
    expect(
      conversations.some((row) => row.kind === ChatConversationKind.GROUP),
    ).toBe(true)
    const members = await fastify.db
      .select()
      .from(chatMembersTable)
      .where(inArray(chatMembersTable.conversationId, privateIds))
    for (const member of members) {
      expect(simIds.has(member.userId)).toBe(true)
    }
  }, 120_000)

  it('chat never replies to a real attendee', async () => {
    const [sample] = users.filter((user) => user.role === 'attendee')
    const real = await new UsersRepository(fastify.db).create({
      username: 'real-chatter',
      password: 'x',
      status: UserStatus.ACTIVE,
      isSuper: false,
      mustChangePassword: false,
      isSimulated: false,
      permissionGroupId: sample.permissionGroupId,
      nickname: 'RealChatter',
      clanTag: null,
      steam: null,
      discord: null,
      battleNet: null,
      epic: null,
    })
    const [general] = await fastify.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.name, 'general'))
    const token = fastify.jwt.sign(
      {
        userId: real.id,
        username: real.username,
        permissionGroupId: real.permissionGroupId,
        isSuper: false,
        passwordChangedAt: toTokenTime(real.passwordChangedAt),
        sessionEpoch: getSessionEpoch(),
      },
      { sub: real.username, expiresIn: '1d' },
    )
    const response = await fastify.inject({
      method: 'POST',
      url: `/api/general/chat/${String(general.id)}/messages`,
      payload: { body: 'Hello from a real person' },
      cookies: { [fastify.config.APP_STATIC.jwt.cookieName]: token },
    })
    expect(response.statusCode).toBe(200)

    for (let call = 0; call < 30; call++) {
      await chat.run(context)
    }

    const messages = await fastify.db.select().from(chatMessagesTable)
    const realIds = messages
      .filter((message) => message.authorId === real.id)
      .map((message) => message.id)
    expect(realIds.length).toBe(1)
    expect(
      messages.filter((message) =>
        realIds.includes(message.replyToMessageId ?? 0),
      ),
    ).toEqual([])
  }, 120_000)

  it('chat writes and replies into no read-only room', async () => {
    const [general] = await fastify.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.name, 'general'))
    const countGeneral = async () =>
      (await fastify.db.select().from(chatMessagesTable)).filter(
        (message) => message.conversationId === general.id,
      ).length
    const before = await countGeneral()
    await fastify.db
      .update(chatConversationsTable)
      .set({ isReadOnly: true })
      .where(eq(chatConversationsTable.id, general.id))
    try {
      const results: ActionResult[] = []
      for (let call = 0; call < 60; call++) {
        results.push(await chat.run(context))
      }

      // a refused send would answer 403 chatRoomReadOnly
      expect(
        results.filter(
          (result) => typeof result === 'object' && result.statusCode === 403,
        ),
      ).toEqual([])
      expect(await countGeneral()).toBe(before)
    } finally {
      await fastify.db
        .update(chatConversationsTable)
        .set({ isReadOnly: false })
        .where(eq(chatConversationsTable.id, general.id))
    }
  }, 120_000)

  it('chat skips while the chat is switched off', async () => {
    const menu = new MenuRepository(fastify.db)
    const entry = (await menu.findAll()).find((row) => row.titleKey === 'chat')
    if (!entry) {
      throw new Error('the menu entry chat is missing')
    }
    await menu.deactivateEntry(entry.id)
    try {
      for (let call = 0; call < 10; call++) {
        expect(await chat.run(context)).toBe('skipped')
      }
    } finally {
      await menu.activateEntry(entry.id)
    }
  }, 60_000)

  it('an action skips when its user was deleted meanwhile', async () => {
    await isolated.db
      .update(usersTable)
      .set({ checkedInAt: null })
      .where(eq(usersTable.username, 'sim-01'))
      .execute()
    const entrance = users.find((user) => user.role === 'entrance')!
    const removal = await new UsersRepository(fastify.db).remove(entrance.id)
    expect(removal).toBe('removed')

    const result = await checkIn.run(context)

    expect(result).toBe('skipped')
  })
})
