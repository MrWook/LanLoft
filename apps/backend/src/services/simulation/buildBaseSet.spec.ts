import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { count, eq, isNotNull } from 'drizzle-orm'
import { addDays, format, parseISO } from 'date-fns'
import type { FastifyInstance } from 'fastify'
import buildBaseSet, { SIM_GAME_SERVER_COUNT } from './buildBaseSet'
import { PREFERRED_SIM_GAMES } from './actions/gameServer'
import SimulationClient from './SimulationClient'
import createServer from '~/src/createServer'
import SettingsRepository from '~/src/db/repository/Settings'
import SeatingRepository from '~/src/db/repository/Seating'
import UsersRepository from '~/src/db/repository/Users'
import usersTable from '~/src/db/schema/users'
import gameServersTable from '~/src/db/schema/gameServers'
import gamesTable from '~/src/db/schema/independent/games'
import permissionGroupsTable from '~/src/db/schema/permissionGroups'
import itemsTable from '~/src/db/schema/orders/items'
import seatingPlansTable from '~/src/db/schema/seating/seatingPlans'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())

// The server runs on a database of its own, since the spec counts whole tables.
describe('buildBaseSet', () => {
  let isolated: IsolatedDatabase
  let fastify: FastifyInstance
  let settings: SettingsRepository

  const countRows = async (
    table: typeof usersTable | typeof itemsTable | typeof seatingPlansTable,
  ) => {
    const [{ total }] = await isolated.db
      .select({ total: count() })
      .from(table)
      .execute()
    return total
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    vi.stubEnv('APP_MYSQL_DATABASE', isolated.name)
    fastify = await createServer()
    settings = new SettingsRepository(fastify.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await fastify.close()
    vi.unstubAllEnvs()
    await isolated.stop()
  })

  it('creates 40 attendees and 4 staff users, all isSimulated, none super or admin', async () => {
    const users = await buildBaseSet(fastify, new SimulationClient(fastify))

    expect(users.filter((user) => user.role === 'attendee')).toHaveLength(40)
    expect(users.filter((user) => user.role !== 'attendee')).toHaveLength(4)
    const simulated = await isolated.db
      .select({
        isSuper: usersTable.isSuper,
        isSimulated: usersTable.isSimulated,
        groupName: permissionGroupsTable.name,
      })
      .from(usersTable)
      .innerJoin(
        permissionGroupsTable,
        eq(permissionGroupsTable.id, usersTable.permissionGroupId),
      )
      .where(eq(usersTable.isSimulated, true))
      .execute()
    expect(simulated).toHaveLength(44)
    expect(simulated.every((user) => user.isSimulated && !user.isSuper)).toBe(
      true,
    )
    expect(simulated.map((user) => user.groupName)).not.toContain('admin')
    expect(users.map((user) => user.username)).toContain('sim-orga')
  })

  it('activates a seating plan with at least 40 seats when none is active', async () => {
    const plan = await new SeatingRepository(fastify.db).findActivePlan()

    expect(plan?.name).toBe('Simulation')
    const seats = plan?.elements.flatMap((element) => element.seats) ?? []
    expect(seats.length).toBeGreaterThanOrEqual(40)
  })

  it('creates catalog items when the catalog is empty', async () => {
    expect(await countRows(itemsTable)).toBeGreaterThanOrEqual(4)
  })

  it('moves the party dates to today when today is outside them', async () => {
    const timeZone = (await settings.findValue('timeZone')) ?? 'Europe/Berlin'
    const today = todayIn(timeZone)

    const start = await settings.findValue('lanPartyStart')
    const end = await settings.findValue('lanPartyEnd')

    expect(start).toBe(today)
    expect(end! > today).toBe(true)
  })

  it('keeps party dates that already lie around today', async () => {
    const timeZone = (await settings.findValue('timeZone')) ?? 'Europe/Berlin'
    const today = todayIn(timeZone)
    const end = format(addDays(parseISO(today), 10), 'yyyy-MM-dd')
    const start = (await settings.findValue('lanPartyStart'))!
    await settings.update('lanPartyEnd', end)

    await buildBaseSet(fastify, new SimulationClient(fastify))

    expect(await settings.findValue('lanPartyStart')).toBe(start)
    expect(await settings.findValue('lanPartyEnd')).toBe(end)
  })

  it('a second call creates nothing new', async () => {
    const readCounts = async () => {
      const userCount = await countRows(usersTable)
      const planCount = await countRows(seatingPlansTable)
      const itemCount = await countRows(itemsTable)
      return { users: userCount, plans: planCount, items: itemCount }
    }
    const before = await readCounts()

    const users = await buildBaseSet(fastify, new SimulationClient(fastify))

    expect(users).toHaveLength(44)
    const after = await readCounts()
    expect(after).toEqual(before)
  })

  it('creates the simulated game servers once', async () => {
    await buildBaseSet(fastify, new SimulationClient(fastify))
    await buildBaseSet(fastify, new SimulationClient(fastify))

    const servers = await isolated.db
      .select()
      .from(gameServersTable)
      .where(eq(gameServersTable.isSimulated, true))
      .execute()
    const games = await isolated.db
      .select({ gamedigId: gamesTable.gamedigId })
      .from(gamesTable)
      .execute()
    const gamedigIds = games.flatMap((game) =>
      game.gamedigId ? [game.gamedigId] : [],
    )
    expect(servers).toHaveLength(SIM_GAME_SERVER_COUNT)
    for (const server of servers) {
      expect(server.ip.startsWith('192.0.2.')).toBe(true)
      expect(gamedigIds).toContain(server.gamedigId)
    }
    const preferred = PREFERRED_SIM_GAMES.filter((id) =>
      gamedigIds.includes(id),
    )
    expect(preferred.length).toBeGreaterThan(0)
    expect(servers.map((server) => server.gamedigId)).toEqual(
      expect.arrayContaining(preferred),
    )
  })

  it('creates no game server without a game that GameDig knows', async () => {
    const games = await isolated.db.select().from(gamesTable).execute()
    await isolated.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.isSimulated, true))
      .execute()
    await isolated.db
      .update(gamesTable)
      .set({ gamedigId: '' })
      .where(isNotNull(gamesTable.name))
      .execute()

    await buildBaseSet(fastify, new SimulationClient(fastify))

    const servers = await isolated.db
      .select({ id: gameServersTable.id })
      .from(gameServersTable)
      .where(eq(gameServersTable.isSimulated, true))
      .execute()
    expect(servers).toHaveLength(0)
    for (const game of games) {
      await isolated.db
        .update(gamesTable)
        .set({ gamedigId: game.gamedigId })
        .where(eq(gamesTable.name, game.name))
        .execute()
    }
  })

  it('SimulationClient sends as the user', async () => {
    const client = new SimulationClient(fastify)
    const users = await buildBaseSet(fastify, client)
    const user = users.find((candidate) => candidate.username === 'sim-07')!

    const response = await client.request(user, {
      method: 'GET',
      url: '/api/profile',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json).toMatchObject({ username: 'sim-07' })
  })

  it('leaves a real user with a simulated name alone', async () => {
    await isolated.db
      .update(usersTable)
      .set({ isSimulated: false })
      .where(eq(usersTable.username, 'sim-40'))
      .execute()
    const before = await countRows(usersTable)

    const users = await buildBaseSet(fastify, new SimulationClient(fastify))

    expect(users).toHaveLength(43)
    expect(users.map((user) => user.username)).not.toContain('sim-40')
    expect(await countRows(usersTable)).toBe(before)
    const [real] = await isolated.db
      .select({ isSimulated: usersTable.isSimulated })
      .from(usersTable)
      .where(eq(usersTable.username, 'sim-40'))
      .execute()
    expect(real.isSimulated).toBe(false)
  })

  // Runs last, since a later buildBaseSet would create the deleted user again
  it('SimulationClient skips a user deleted before the request', async () => {
    const users = await buildBaseSet(fastify, new SimulationClient(fastify))
    const user = users.find((candidate) => candidate.username === 'sim-39')!
    await new UsersRepository(fastify.db).remove(user.id)
    const inject = vi.spyOn(fastify, 'inject')

    const response = await new SimulationClient(fastify).request(user, {
      method: 'GET',
      url: '/api/profile',
    })

    expect(response).toEqual({ statusCode: 401, json: null })
    expect(inject).not.toHaveBeenCalled()
    inject.mockRestore()
  })
})
