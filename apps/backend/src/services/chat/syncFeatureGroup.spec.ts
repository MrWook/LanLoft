import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, asc, eq } from 'drizzle-orm'
import {
  CHAT_NAME_MAX_LENGTH,
  ChatConversationKind,
  ChatOwnerFeature,
} from '@repo/shared/src/api/general/chat/chat.schema'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import chatBlocksTable from '../../db/schema/chat/chatBlocks'
import chatConversationsTable from '../../db/schema/chat/chatConversations'
import chatGroupLeavesTable from '../../db/schema/chat/chatGroupLeaves'
import chatMembersTable from '../../db/schema/chat/chatMembers'
import menuTable from '../../db/schema/independent/menu'
import settingsTable from '../../db/schema/independent/settings'
import syncFeatureGroup, { renameFeatureGroup } from './syncFeatureGroup'

class Rollback extends Error {}

describe('syncFeatureGroup', () => {
  let drizzleSetup: DrizzleSetup
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  const userIds: number[] = []
  const featureId = 987_654

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user.id
  }

  // Every spec runs in a transaction that is rolled back, so the setting, the menu entry and the groups it makes
  // never reach the specs that run beside this one.
  const inTransaction = async (
    run: (tx: Executor) => Promise<void>,
  ): Promise<void> => {
    try {
      await drizzleSetup.db.transaction(async (tx) => {
        await tx
          .insert(settingsTable)
          .values({ name: 'chatFeatureGroups', value: 'true' })
          .onDuplicateKeyUpdate({ set: { value: 'true' } })
          .execute()
        await setChatMenu(tx, true)
        await run(tx)
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) {
        throw error
      }
    }
  }

  const setChatMenu = async (tx: Executor, isActive: boolean) => {
    const entry = (
      await tx
        .select({ id: menuTable.id })
        .from(menuTable)
        .where(eq(menuTable.titleKey, 'chat'))
        .execute()
    ).at(0)
    if (entry) {
      await tx
        .update(menuTable)
        .set({ isActive })
        .where(eq(menuTable.id, entry.id))
        .execute()
      return
    }
    await tx.insert(menuTable).values({ titleKey: 'chat', isActive }).execute()
  }

  const setSetting = async (tx: Executor, value: string) => {
    await tx
      .update(settingsTable)
      .set({ value })
      .where(eq(settingsTable.name, 'chatFeatureGroups'))
      .execute()
  }

  const sync = async (
    tx: Executor,
    memberIds: readonly number[],
    name = 'Team Rocket',
  ) =>
    await syncFeatureGroup(tx, {
      feature: ChatOwnerFeature.TOURNAMENT_TEAM,
      featureId,
      name,
      memberIds,
    })

  const findGroups = async (tx: Executor) =>
    await tx
      .select()
      .from(chatConversationsTable)
      .where(
        and(
          eq(chatConversationsTable.ownerFeature, 'tournamentTeam'),
          eq(chatConversationsTable.ownerFeatureId, featureId),
        ),
      )
      .execute()

  const findMemberIds = async (tx: Executor, conversationId: number) =>
    (
      await tx
        .select({ userId: chatMembersTable.userId })
        .from(chatMembersTable)
        .where(eq(chatMembersTable.conversationId, conversationId))
        .orderBy(asc(chatMembersTable.userId))
        .execute()
    ).map((row) => row.userId)

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterAll(async () => {
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('should create the group at the second member', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      const result = await sync(tx, [first, second])

      const [group] = await findGroups(tx)
      expect(group).toMatchObject({
        kind: ChatConversationKind.GROUP,
        name: 'Team Rocket',
        ownerId: null,
      })
      expect(result).toEqual({
        conversationId: group.id,
        added: [first, second],
        removed: [],
        memberIds: [first, second],
      })
      expect(await findMemberIds(tx, group.id)).toEqual([first, second])
    })
  })

  it('should do nothing for one member', async () => {
    const first = await seedUser()
    await inTransaction(async (tx) => {
      const result = await sync(tx, [first])

      expect(result).toEqual({
        conversationId: null,
        added: [],
        removed: [],
        memberIds: [],
      })
      expect(await findGroups(tx)).toEqual([])
    })
  })

  it('should add a joining member', async () => {
    const [first, second, third] = [
      await seedUser(),
      await seedUser(),
      await seedUser(),
    ]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second])

      const result = await sync(tx, [first, second, third])

      expect(result).toEqual({
        conversationId: created.conversationId,
        added: [third],
        removed: [],
        memberIds: [first, second, third],
      })
      expect(await findMemberIds(tx, created.conversationId ?? 0)).toEqual([
        first,
        second,
        third,
      ])
    })
  })

  it('should remove a leaving member', async () => {
    const [first, second, third] = [
      await seedUser(),
      await seedUser(),
      await seedUser(),
    ]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second, third])

      const result = await sync(tx, [first, third])

      expect(result).toEqual({
        conversationId: created.conversationId,
        added: [],
        removed: [second],
        memberIds: [first, third],
      })
      expect(await findMemberIds(tx, created.conversationId ?? 0)).toEqual([
        first,
        third,
      ])
    })
  })

  it('should keep the group when the team shrinks to one', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second])

      const result = await sync(tx, [first])

      expect(result.removed).toEqual([second])
      expect(await findGroups(tx)).toHaveLength(1)
      expect(await findMemberIds(tx, created.conversationId ?? 0)).toEqual([
        first,
      ])
    })
  })

  it('should not add a member who left the group again, after leaving and rejoining the team', async () => {
    const [first, second, third] = [
      await seedUser(),
      await seedUser(),
      await seedUser(),
    ]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second, third])
      const conversationId = created.conversationId ?? 0
      await tx
        .delete(chatMembersTable)
        .where(
          and(
            eq(chatMembersTable.conversationId, conversationId),
            eq(chatMembersTable.userId, third),
          ),
        )
        .execute()
      await tx
        .insert(chatGroupLeavesTable)
        .values({ conversationId, userId: third })
        .execute()

      await sync(tx, [first, second])
      const result = await sync(tx, [first, second, third])

      expect(result.added).toEqual([])
      expect(await findMemberIds(tx, conversationId)).toEqual([first, second])
    })
  })

  it('should add a member who blocked another member', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      await tx
        .insert(chatBlocksTable)
        .values({ blockerId: first, blockedId: second, createdAt: new Date() })
        .execute()

      const result = await sync(tx, [first, second])

      expect(result.added).toEqual([first, second])
    })
  })

  it('should do nothing while the setting is off', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      await setSetting(tx, 'false')

      const result = await sync(tx, [first, second])

      expect(result).toEqual({
        conversationId: null,
        added: [],
        removed: [],
        memberIds: [],
      })
      expect(await findGroups(tx)).toEqual([])
    })
  })

  it('should do nothing while the chat is inactive', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      await setChatMenu(tx, false)

      const result = await sync(tx, [first, second])

      expect(result).toEqual({
        conversationId: null,
        added: [],
        removed: [],
        memberIds: [],
      })
      expect(await findGroups(tx)).toEqual([])
    })
  })

  it('should remove a leaving member while the setting is off, and add nobody', async () => {
    const [first, second, third] = [
      await seedUser(),
      await seedUser(),
      await seedUser(),
    ]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second])
      await setSetting(tx, 'false')

      const result = await sync(tx, [first, third])

      expect(result).toEqual({
        conversationId: created.conversationId,
        added: [],
        removed: [second],
        memberIds: [first],
      })
      expect(await findMemberIds(tx, created.conversationId ?? 0)).toEqual([
        first,
      ])
    })
  })

  it('should remove a leaving member while the chat is inactive', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      await sync(tx, [first, second])
      await setChatMenu(tx, false)

      const result = await sync(tx, [first])

      expect(result.removed).toEqual([second])
      expect(result.added).toEqual([])
    })
  })

  it('should report the members the group holds after the change', async () => {
    const [first, second, third] = [
      await seedUser(),
      await seedUser(),
      await seedUser(),
    ]
    await inTransaction(async (tx) => {
      await sync(tx, [first, second])

      const result = await sync(tx, [first, second, third])

      expect([...result.memberIds].sort()).toEqual(
        [first, second, third].sort(),
      )
    })
  })

  it('should cut a long name to CHAT_NAME_MAX_LENGTH', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      await sync(tx, [first, second], 'x'.repeat(CHAT_NAME_MAX_LENGTH + 20))

      const [group] = await findGroups(tx)
      expect(group.name).toBe('x'.repeat(CHAT_NAME_MAX_LENGTH))
    })
  })

  it('should rename the group', async () => {
    const [first, second] = [await seedUser(), await seedUser()]
    await inTransaction(async (tx) => {
      const created = await sync(tx, [first, second])

      const id = await renameFeatureGroup(
        tx,
        ChatOwnerFeature.TOURNAMENT_TEAM,
        featureId,
        'Team Rocket Reloaded',
      )
      const missing = await renameFeatureGroup(
        tx,
        ChatOwnerFeature.GAME_SEARCH,
        featureId,
        'No group',
      )

      expect(id).toBe(created.conversationId)
      expect(missing).toBeNull()
      const [group] = await findGroups(tx)
      expect(group.name).toBe('Team Rocket Reloaded')
    })
  })
})
