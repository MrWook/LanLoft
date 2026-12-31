import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { ChatOwnerFeature } from '@repo/shared/src/api/general/chat/chat.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import GameSearchTestRepository from '~/tests/db/repositories/GameSearchTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import chatConversationsTable from '~/src/db/schema/chat/chatConversations'
import chatMembersTable from '~/src/db/schema/chat/chatMembers'
import menuTable from '~/src/db/schema/independent/menu'
import settingsTable from '~/src/db/schema/independent/settings'
import GameSearchRepository from './GameSearch'
import TournamentRepository from './Tournament'
import TournamentTeamsRepository from './TournamentTeams'

const OPEN = [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN]

// The team and search routes sync a chat group in the transaction that moves the members. The sync only works while
// the setting and the chat menu entry are on, which needs committed rows, so this file switches them on for its own
// duration. Every test runs one after another inside this file.
describe('chat groups of teams and game searches', () => {
  let drizzleSetup: DrizzleSetup
  let pool: Pool
  let teams: TournamentTeamsRepository
  let searches: GameSearchRepository
  let tournamentRepository: TournamentTestRepository
  let searchTestRepository: GameSearchTestRepository
  let usersRepository: UsersTestRepository
  let gamesRepository: GamesTestRepository
  let permissionGroupId: number
  let createdMenuId: number | null = null
  let tournamentIds: number[] = []
  let searchIds: number[] = []
  let teamIds: number[] = []
  let userIds: number[] = []

  const seedUser = async (nickname?: string) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      ...(nickname ? { nickname } : {}),
    })
    userIds.push(user.id)
    return user
  }

  const findGroup = async (feature: ChatOwnerFeature, featureId: number) =>
    (
      await drizzleSetup.db
        .select()
        .from(chatConversationsTable)
        .where(
          and(
            eq(chatConversationsTable.ownerFeature, feature),
            eq(chatConversationsTable.ownerFeatureId, featureId),
          ),
        )
        .execute()
    ).at(0)

  const findGroups = async (feature: ChatOwnerFeature, featureId: number) =>
    await drizzleSetup.db
      .select({ id: chatConversationsTable.id })
      .from(chatConversationsTable)
      .where(
        and(
          eq(chatConversationsTable.ownerFeature, feature),
          eq(chatConversationsTable.ownerFeatureId, featureId),
        ),
      )
      .execute()

  const memberIdsOf = async (conversationId: number) =>
    (
      await drizzleSetup.db
        .select({ userId: chatMembersTable.userId })
        .from(chatMembersTable)
        .where(eq(chatMembersTable.conversationId, conversationId))
        .orderBy(asc(chatMembersTable.userId))
        .execute()
    ).map((row) => row.userId)

  const sorted = (ids: readonly number[]) => [...ids].sort((a, b) => a - b)

  const seedTeam = async (
    teamSize: number,
    memberCount: number,
    name = 'Team Rocket',
  ) => {
    const tournament = await tournamentRepository.seedEntry({
      name: 'CS2 Cup',
      teamSize,
    })
    tournamentIds.push(tournament.id)
    const members = []
    for (let index = 0; index < memberCount; index++) {
      members.push(await seedUser())
    }
    const team = await tournamentRepository.seedTeam(
      tournament.id,
      { name },
      members.map((member) => ({ userId: member.id })),
    )
    teamIds.push(team.id)
    return { tournament, team, members }
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    pool = mysql.createPool({
      host: process.env.TEST_DB_HOST!,
      port: Number(process.env.TEST_DB_PORT),
      user: process.env.TEST_DB_USER!,
      password: process.env.TEST_DB_PASSWORD!,
      database: process.env.TEST_DB_NAME!,
      connectionLimit: 4,
    })
    // opens every connection up front, so the calls of a test start together
    const connections = await Promise.all(
      Array.from({ length: 4 }, () => pool.getConnection()),
    )
    for (const connection of connections) {
      connection.release()
    }
    const poolDb = drizzle({ client: pool })
    teams = new TournamentTeamsRepository(poolDb)
    searches = new GameSearchRepository(poolDb)
    tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    searchTestRepository = new GameSearchTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
    await gamesRepository.seedEntry({
      name: 'CS2',
      gamedigId: null,
      etiId: null,
    })
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id

    await drizzleSetup.db
      .insert(settingsTable)
      .values({ name: 'chatFeatureGroups', value: 'true' })
      .onDuplicateKeyUpdate({ set: { value: 'true' } })
      .execute()
    const entry = (
      await drizzleSetup.db
        .select({ id: menuTable.id })
        .from(menuTable)
        .where(eq(menuTable.titleKey, 'chat'))
        .execute()
    ).at(0)
    if (entry) {
      await drizzleSetup.db
        .update(menuTable)
        .set({ isActive: true })
        .where(eq(menuTable.id, entry.id))
        .execute()
    } else {
      const [{ id }] = await drizzleSetup.db
        .insert(menuTable)
        .values({ titleKey: 'chat', isActive: true })
        .$returningId()
      createdMenuId = id
    }
  })

  afterEach(async () => {
    // a group goes with its team or search only through the wipe, so the test removes it by hand
    for (const [feature, ids] of [
      [ChatOwnerFeature.GAME_SEARCH, searchIds],
      [ChatOwnerFeature.TOURNAMENT_TEAM, teamIds],
    ] as const) {
      if (ids.length) {
        await drizzleSetup.db
          .delete(chatConversationsTable)
          .where(
            and(
              eq(chatConversationsTable.ownerFeature, feature),
              inArray(chatConversationsTable.ownerFeatureId, ids),
            ),
          )
          .execute()
      }
    }
    for (const id of searchIds) {
      await searchTestRepository.deleteSearch(id)
    }
    for (const id of tournamentIds) {
      await tournamentRepository.deleteEntry(id)
    }
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    searchIds = []
    teamIds = []
    tournamentIds = []
    userIds = []
  })

  afterAll(async () => {
    await drizzleSetup.db
      .update(settingsTable)
      .set({ value: 'false' })
      .where(eq(settingsTable.name, 'chatFeatureGroups'))
      .execute()
    if (createdMenuId !== null) {
      await drizzleSetup.db
        .delete(menuTable)
        .where(eq(menuTable.id, createdMenuId))
        .execute()
    }
    await gamesRepository.deleteEntry('CS2')
    await pool.end()
    await drizzleSetup.stop()
  })

  describe('team', () => {
    it("should open the team's group with the second member and name it after the team and the tournament", async () => {
      const { tournament, team, members } = await seedTeam(3, 1)
      const joiner = await seedUser()
      expect(await findGroup(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)).toBe(
        undefined,
      )

      const change = await teams.addMember(
        tournament.id,
        team.id,
        { userId: joiner.id },
        OPEN,
      )

      const group = await findGroup(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)
      expect(group?.name).toBe('Team Rocket · CS2 Cup')
      expect(change.conversationId).toBe(group?.id)
      expect(sorted(change.added)).toEqual(sorted([members[0].id, joiner.id]))
      expect(await memberIdsOf(change.conversationId ?? 0)).toEqual(
        sorted([members[0].id, joiner.id]),
      )
    })

    it('should open no group in a 1v1 tournament', async () => {
      const { tournament, team } = await seedTeam(1, 1)

      const joiner = await seedUser()
      const created = await teams.createTeam(
        tournament.id,
        {
          name: 'solo',
          status: TournamentTeamStatus.REGISTERED,
          members: [{ userId: joiner.id }],
        },
        OPEN,
      )

      teamIds.push(created.id)
      expect(created.groupChange.conversationId).toBeNull()
      expect(
        await findGroups(ChatOwnerFeature.TOURNAMENT_TEAM, team.id),
      ).toEqual([])
      expect(
        await findGroups(ChatOwnerFeature.TOURNAMENT_TEAM, created.id),
      ).toEqual([])
    })

    it('should add both of two members who join at once to one group', async () => {
      const { tournament, team, members } = await seedTeam(4, 1)
      const [second, third] = [await seedUser(), await seedUser()]

      const changes = await Promise.all([
        teams.addMember(tournament.id, team.id, { userId: second.id }, OPEN),
        teams.addMember(tournament.id, team.id, { userId: third.id }, OPEN),
      ])

      const groups = await findGroups(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)
      expect(groups).toHaveLength(1)
      expect(changes.map((change) => change.conversationId)).toEqual([
        groups[0].id,
        groups[0].id,
      ])
      expect(await memberIdsOf(groups[0].id)).toEqual(
        sorted([members[0].id, second.id, third.id]),
      )
    })

    it('should take the member who leaves out of the group and keep it', async () => {
      const { tournament, team, members } = await seedTeam(3, 2)
      const joiner = await seedUser()
      await teams.addMember(tournament.id, team.id, { userId: joiner.id }, OPEN)
      const membership = await teams.findMembership(
        tournament.id,
        members[1].id,
      )

      const change = await teams.removeMember(
        tournament.id,
        membership?.memberId ?? 0,
        OPEN,
      )

      expect(change.removed).toEqual([members[1].id])
      expect(await memberIdsOf(change.conversationId ?? 0)).not.toContain(
        members[1].id,
      )
    })

    it('should keep the group with its members when the team is removed', async () => {
      const { tournament, team, members } = await seedTeam(3, 1)
      const joiner = await seedUser()
      const change = await teams.addMember(
        tournament.id,
        team.id,
        { userId: joiner.id },
        OPEN,
      )

      await teams.removeTeam(tournament.id, team.id, OPEN)

      const group = await findGroup(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)
      expect(group?.id).toBe(change.conversationId)
      expect(await memberIdsOf(group?.id ?? 0)).toContain(members[0].id)
      expect(await memberIdsOf(group?.id ?? 0)).toHaveLength(2)
    })

    it('should keep the group with its members when the tournament is done', async () => {
      const { tournament, team } = await seedTeam(3, 1)
      const joiner = await seedUser()
      const change = await teams.addMember(
        tournament.id,
        team.id,
        { userId: joiner.id },
        OPEN,
      )

      const isFinished = await new TournamentRepository(
        drizzleSetup.db,
      ).setStatus(tournament.id, OPEN, TournamentStatus.DONE)

      expect(isFinished).toBe(true)
      const group = await findGroup(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)
      expect(group?.id).toBe(change.conversationId)
      expect(await memberIdsOf(group?.id ?? 0)).toHaveLength(2)
    })

    it("should rename the team's group with the team", async () => {
      const { tournament, team, members } = await seedTeam(3, 1)
      const joiner = await seedUser()
      await teams.addMember(tournament.id, team.id, { userId: joiner.id }, OPEN)

      const conversationId = await teams.updateTeam(
        tournament.id,
        team.id,
        { name: 'Team Silver' },
        OPEN,
        members[0].id,
      )

      const group = await findGroup(ChatOwnerFeature.TOURNAMENT_TEAM, team.id)
      expect(conversationId).toBe(group?.id)
      expect(group?.name).toBe('Team Silver · CS2 Cup')
    })
  })

  describe('game search', () => {
    const seedSearch = async (maxPlayers = 4) => {
      const creator = await seedUser('anna')
      const id = await searchTestRepository.seedSearch(creator.id, {
        gameName: 'CS2',
        maxPlayers,
      })
      searchIds.push(id)
      return { id, creator }
    }

    it("should open the search's group at the second player and name it after the game and the creator", async () => {
      const { id, creator } = await seedSearch()
      const player = await seedUser()

      const change = await searches.join(id, player.id, new Date())

      const group = await findGroup(ChatOwnerFeature.GAME_SEARCH, id)
      expect(group?.name).toBe('CS2 · search of anna')
      expect(change.conversationId).toBe(group?.id)
      expect(sorted(change.added)).toEqual(sorted([creator.id, player.id]))
    })

    it('should add both of two players who join at once to one group', async () => {
      const { id, creator } = await seedSearch()
      const [first, second] = [await seedUser(), await seedUser()]

      await Promise.all([
        searches.join(id, first.id, new Date()),
        searches.join(id, second.id, new Date()),
      ])

      const groups = await findGroups(ChatOwnerFeature.GAME_SEARCH, id)
      expect(groups).toHaveLength(1)
      expect(await memberIdsOf(groups[0].id)).toEqual(
        sorted([creator.id, first.id, second.id]),
      )
    })

    it('should take the player who leaves out of the group', async () => {
      const { id } = await seedSearch()
      const [first, second] = [await seedUser(), await seedUser()]
      await searches.join(id, first.id, new Date())
      await searches.join(id, second.id, new Date())

      const change = await searches.leave(id, second.id)

      expect(change.removed).toEqual([second.id])
      expect(await memberIdsOf(change.conversationId ?? 0)).not.toContain(
        second.id,
      )
    })
  })
})
