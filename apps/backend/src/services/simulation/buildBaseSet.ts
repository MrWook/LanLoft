import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import { and, asc, eq, isNotNull, ne } from 'drizzle-orm'
import { addDays, format, parseISO } from 'date-fns'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { LayoutElement } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import UsersRepository from '../../db/repository/Users'
import PermissionGroupsRepository from '../../db/repository/PermissionGroups'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../db/repository/Settings'
import SeatingRepository from '../../db/repository/Seating'
import OrderCatalogRepository from '../../db/repository/OrderCatalog'
import GameServersRepository from '../../db/repository/GameServers'
import { gamesTable } from '../../db/schema/independent/games'
import gameServersTable from '../../db/schema/gameServers'
import type SimulationClient from './SimulationClient'
import { PREFERRED_SIM_GAMES } from './actions/gameServer'
import { SIMULATED_USERS, type SimUser } from './simulatedUsers'

export type { SimUser } from './simulatedUsers'

// the password is random and nobody knows it, so the cheapest cost keeps the 44 hashes fast
const BCRYPT_COST = 4
const PLAN_NAME = 'Simulation'
const PLAN_COLUMNS = 8
const PLAN_ROWS = 6
const HALL_CM = 1000
export const SIM_GAME_SERVER_COUNT = 4
// 192.0.2.0/24 is reserved for documentation (RFC 5737), so no simulated server can point at a real machine
const GAME_SERVER_NETWORK = '192.0.2.'
const FIRST_GAME_SERVER_HOST = 10
// the usual port of the game is unknown, and the simulation feeds the status itself
const GAME_SERVER_PORT = '27015'

const CATALOG_ITEMS = [
  { name: 'Cola', description: 'Eiskalt', price: 250, stock: null },
  {
    name: 'Club-Mate',
    description: 'Für lange Nächte',
    price: 300,
    stock: null,
  },
  { name: 'Pizza', description: 'Salami', price: 600, stock: 100 },
  { name: 'Chips', description: 'Paprika', price: 200, stock: 100 },
  { name: 'Energy Drink', description: '0,25 l', price: 350, stock: 100 },
]

// A base set that failed halfway would leave the simulation without seats or items, so the setup requests must succeed
const requireOk = async (
  client: SimulationClient,
  user: SimUser,
  options: Parameters<SimulationClient['request']>[1],
) => {
  const response = await client.request(user, options)
  if (response.statusCode !== 200) {
    throw new Error(
      `${options.method} ${options.url} answered ${String(response.statusCode)}`,
    )
  }
  return response
}

const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())

const ensureUsers = async (fastify: FastifyInstance): Promise<SimUser[]> => {
  const users = new UsersRepository(fastify.db)
  const groups = new PermissionGroupsRepository(fastify.db)
  const groupIds = new Map<string, number>()
  const result: SimUser[] = []

  for (const spec of SIMULATED_USERS) {
    let groupId = groupIds.get(spec.groupName)
    if (groupId === undefined) {
      const group = await groups.findByName(spec.groupName)
      if (!group) {
        throw new Error(`The permission group ${spec.groupName} is missing`)
      }
      groupId = group.id
      groupIds.set(spec.groupName, groupId)
    }
    const existing = await users.findByUsername(spec.username)
    if (existing) {
      // a real user who happens to carry the name is none of the simulation's business
      if (!existing.isSimulated) {
        continue
      }
      result.push({
        id: existing.id,
        username: existing.username,
        permissionGroupId: existing.permissionGroupId,
        role: spec.role,
      })
      continue
    }
    // nobody logs in as a simulated user, the client signs their tokens itself
    const password = await bcrypt.hash(
      randomBytes(24).toString('base64url'),
      BCRYPT_COST,
    )
    const created = await users.create({
      username: spec.username,
      password,
      status: UserStatus.ACTIVE,
      isSuper: false,
      mustChangePassword: false,
      isSimulated: true,
      permissionGroupId: groupId,
      nickname: spec.nickname,
      clanTag: spec.clanTag,
      steam: spec.steam,
      discord: spec.discord,
      battleNet: spec.battleNet,
      epic: spec.epic,
    })
    result.push({
      id: created.id,
      username: spec.username,
      permissionGroupId: groupId,
      role: spec.role,
    })
  }
  return result
}

const ensurePartyDates = async (fastify: FastifyInstance) => {
  const settings = new SettingsRepository(fastify.db)
  const timeZone = (await settings.findValue('timeZone')) ?? DEFAULT_TIME_ZONE
  const today = todayIn(timeZone)
  const start = (await settings.findValue('lanPartyStart')) ?? ''
  const end = (await settings.findValue('lanPartyEnd')) ?? ''
  // the dates are plain days, so the strings compare like the days do
  const isInside = start.slice(0, 10) <= today && today <= end.slice(0, 10)
  if (isInside) {
    return
  }
  await settings.update('lanPartyStart', today)
  await settings.update(
    'lanPartyEnd',
    format(addDays(parseISO(today), 2), 'yyyy-MM-dd'),
  )
}

// One table per row with a seat per column along its top edge
const gridLayout = (): LayoutElement[] =>
  Array.from({ length: PLAN_ROWS }, (_, row) => ({
    kind: SeatingElementKind.TABLE,
    label: `Reihe ${String(row + 1)}`,
    x: 100,
    y: 100 + row * 140,
    widthCm: PLAN_COLUMNS * 80,
    depthCm: 100,
    seats: Array.from({ length: PLAN_COLUMNS }, (_seat, column) => ({
      side: SeatingSide.TOP,
      position: column,
      label: `${String.fromCharCode(65 + row)}${String(column + 1)}`,
    })),
  }))

const ensureSeatingPlan = async (
  fastify: FastifyInstance,
  client: SimulationClient,
  orga: SimUser,
) => {
  const activePlan = await new SeatingRepository(fastify.db).findActivePlan()
  if (activePlan) {
    return
  }
  const hall = { widthCm: HALL_CM, depthCm: HALL_CM }
  const created = await requireOk(client, orga, {
    method: 'POST',
    url: '/api/admin/seating',
    body: { name: PLAN_NAME, ...hall },
  })
  const { id } = created.json as { id: number }
  await requireOk(client, orga, {
    method: 'PUT',
    url: `/api/admin/seating/${String(id)}`,
    body: {
      // the plan was just created, so no layout save came in before this one
      version: 0,
      name: PLAN_NAME,
      ...hall,
      elements: gridLayout(),
      confirmedRemovals: [],
    },
  })
  await requireOk(client, orga, {
    method: 'POST',
    url: `/api/admin/seating/${String(id)}/activate`,
  })
}

const ensureCatalog = async (
  fastify: FastifyInstance,
  client: SimulationClient,
  seller: SimUser,
) => {
  const catalog = await new OrderCatalogRepository(fastify.db).findAll()
  if (catalog.paymentMethods.length === 0) {
    await requireOk(client, seller, {
      method: 'POST',
      url: '/api/admin/orders/catalog/payment-methods',
      body: { name: 'Bar', isActive: true, kind: PaymentMethodKind.MANUAL },
    })
  }
  if (catalog.items.length > 0) {
    return
  }
  for (const item of CATALOG_ITEMS) {
    await requireOk(client, seller, {
      method: 'POST',
      url: '/api/admin/orders/catalog/items',
      body: { ...item, minStock: null, isActive: true, tagIds: [] },
    })
  }
}

// Creates the missing simulated servers on games GameDig knows, and never a game, so a base set without such a game
// has no servers.
const ensureGameServers = async (fastify: FastifyInstance) => {
  const existing = await fastify.db
    .select({ ip: gameServersTable.ip })
    .from(gameServersTable)
    .where(eq(gameServersTable.isSimulated, true))
    .execute()
  const missing = SIM_GAME_SERVER_COUNT - existing.length
  if (missing <= 0) {
    return
  }
  const games = await fastify.db
    .select({ gamedigId: gamesTable.gamedigId })
    .from(gamesTable)
    .where(and(isNotNull(gamesTable.gamedigId), ne(gamesTable.gamedigId, '')))
    .orderBy(asc(gamesTable.name))
    .execute()
  const allIds = games.flatMap((game) =>
    game.gamedigId ? [game.gamedigId] : [],
  )
  // The games whose maps the simulation knows come first, the rest follow by name
  const gamedigIds = [
    ...PREFERRED_SIM_GAMES.filter((id) => allIds.includes(id)),
    ...allIds.filter((id) => !PREFERRED_SIM_GAMES.includes(id)),
  ]
  if (gamedigIds.length === 0) {
    return
  }
  const usedIps = new Set(existing.map((server) => server.ip))
  const repository = new GameServersRepository(fastify.db)
  let host = FIRST_GAME_SERVER_HOST
  for (let index = existing.length; index < SIM_GAME_SERVER_COUNT; index++) {
    while (usedIps.has(`${GAME_SERVER_NETWORK}${String(host)}`)) {
      host++
    }
    const gamedigId = gamedigIds[index % gamedigIds.length]
    await repository.create({
      gamedigId,
      ip: `${GAME_SERVER_NETWORK}${String(host)}`,
      port: GAME_SERVER_PORT,
      customServer: false,
      isSimulated: true,
    })
    host++
  }
}

// Every part is built only when it is missing, so a second start after a stop adds nothing
export default async function buildBaseSet(
  fastify: FastifyInstance,
  client: SimulationClient,
): Promise<SimUser[]> {
  const users = await ensureUsers(fastify)
  await ensurePartyDates(fastify)
  const orga = users.find((user) => user.role === 'orga')
  const seller = users.find((user) => user.role === 'orders')
  if (!orga || !seller) {
    throw new Error('The staff users of the simulation are missing')
  }
  await ensureSeatingPlan(fastify, client, orga)
  await ensureCatalog(fastify, client, seller)
  await ensureGameServers(fastify)
  return users
}
