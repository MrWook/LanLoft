import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import settingsTable from '~/src/db/schema/independent/settings'
import {
  CHAT_UNREAD_CAP,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import ChatMessagesTestRepository from '~/tests/db/repositories/ChatMessagesTest'
import ChatBlocksTestRepository from '~/tests/db/repositories/ChatBlocksTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import UsersRepository from '../Users'
import ChatConversationsRepository, {
  ChatMemberGone,
} from './ChatConversations'

describe('ChatConversationsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatConversationsTestRepository
  let messagesRepository: ChatMessagesTestRepository
  let blocksRepository: ChatBlocksTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  const userIds: number[] = []
  const conversationIds: number[] = []

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user.id
  }

  const seedConversation = async (
    overwriteEntry?: Parameters<typeof repository.seedEntry>[0],
  ) => {
    const conversation = await repository.seedEntry(overwriteEntry)
    conversationIds.push(conversation.id)
    return conversation
  }

  const seedDirect = async (userId: number, partnerId: number) => {
    const conversation = await repository.seedDirect(userId, partnerId)
    conversationIds.push(conversation.id)
    return conversation
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatConversationsTestRepository(drizzleSetup.db)
    messagesRepository = new ChatMessagesTestRepository(drizzleSetup.db)
    blocksRepository = new ChatBlocksTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterEach(async () => {
    await blocksRepository.deleteOfUsers(userIds)
    await repository.deleteEntries(conversationIds)
    conversationIds.length = 0
  })

  afterAll(async () => {
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  describe('findForUser', () => {
    it('should list a group only for its members', async () => {
      const [member, outsider] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      await repository.seedMember(group.id, member)

      const ofMember = await repository.findForUser(member)
      const ofOutsider = await repository.findForUser(outsider)

      expect(ofMember.map((entry) => entry.id)).toContain(group.id)
      expect(ofOutsider.map((entry) => entry.id)).not.toContain(group.id)
    })

    it('should list the rooms by position, then the groups and direct messages by last message', async () => {
      const [user, partner] = [await seedUser(), await seedUser()]
      const second = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1002,
      })
      const first = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1001,
      })
      const older = await seedConversation({ lastMessageId: 5 })
      const newer = await seedConversation({ lastMessageId: 9 })
      const quiet = await seedConversation({ lastMessageId: null })
      await repository.seedMember(older.id, user)
      await repository.seedMember(newer.id, user)
      await repository.seedMember(quiet.id, user)
      const direct = await seedDirect(user, partner)

      const ids = (await repository.findForUser(user)).map((entry) => entry.id)

      const own = [first.id, second.id, newer.id, older.id, direct.id, quiet.id]
      expect(ids.filter((id) => own.includes(id))).toEqual([
        first.id,
        second.id,
        newer.id,
        older.id,
        direct.id,
        quiet.id,
      ])
    })

    it('should list an empty direct message only to whoever opened it, and to both after its first message', async () => {
      const [opener, partner] = [await seedUser(), await seedUser()]
      const direct = await repository.findOrCreateDirect(opener, partner)
      conversationIds.push(direct.id)

      const ofOpener = await repository.findForUser(opener)
      const ofPartner = await repository.findForUser(partner)

      expect(ofOpener.map((entry) => entry.id)).toContain(direct.id)
      expect(ofPartner.map((entry) => entry.id)).not.toContain(direct.id)

      await messagesRepository.create({
        conversationId: direct.id,
        authorId: opener,
        body: 'someMessage',
        replyToMessageId: null,
        mentionedUserIds: [],
      })

      const afterOfOpener = await repository.findForUser(opener)
      const afterOfPartner = await repository.findForUser(partner)

      expect(afterOfOpener.map((entry) => entry.id)).toContain(direct.id)
      expect(afterOfPartner.map((entry) => entry.id)).toContain(direct.id)
    })

    it('should name the partner of a direct message and the members of a group', async () => {
      const [user, partner, other] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const direct = await seedDirect(user, partner)
      const group = await seedConversation({ ownerId: user })
      await repository.seedMember(group.id, user)
      await repository.seedMember(group.id, other)

      const list = await repository.findForUser(user)

      expect(list.find((entry) => entry.id === direct.id)).toMatchObject({
        kind: ChatConversationKind.DIRECT,
        partnerId: partner,
        memberIds: [user, partner].sort((a, b) => a - b),
      })
      expect(list.find((entry) => entry.id === group.id)).toMatchObject({
        partnerId: null,
        ownerId: user,
        isFeatureOwned: false,
        ownerFeature: null,
        memberIds: [user, other],
      })
    })

    it('should count unread messages and mentions after the read marker', async () => {
      const [user, author] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      const first = await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: author,
      })
      await repository.seedMember(group.id, user, {
        lastReadMessageId: first.id,
      })
      const mentioning = await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: author,
      })
      await messagesRepository.seedMention(mentioning.id, user)
      await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: author,
      })

      const entry = (await repository.findForUser(user)).find(
        (candidate) => candidate.id === group.id,
      )

      expect(entry).toMatchObject({
        unreadCount: 2,
        mentionCount: 1,
        lastReadMessageId: first.id,
      })
    })

    it("should cap the unread count at 100 and leave out the messages of blocked authors and one's own", async () => {
      const [user, author, blocked] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const group = await seedConversation()
      await repository.seedMember(group.id, user)
      await blocksRepository.block(user, blocked)
      await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: user,
      })
      await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: blocked,
      })
      await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: author,
        body: '',
        deletedAt: new Date('2025-10-10T11:00:00.000Z'),
      })
      const find = async () =>
        (await repository.findForUser(user)).find(
          (candidate) => candidate.id === group.id,
        )

      expect(await find()).toMatchObject({ unreadCount: 0, mentionCount: 0 })

      for (let index = 0; index < CHAT_UNREAD_CAP + 10; index++) {
        await messagesRepository.seedEntry({
          conversationId: group.id,
          authorId: author,
        })
      }

      expect((await find())?.unreadCount).toBe(CHAT_UNREAD_CAP + 1)
    })

    it('should leave out the mentions of blocked authors', async () => {
      const [user, blocked] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      await repository.seedMember(group.id, user)
      await blocksRepository.block(user, blocked)
      const message = await messagesRepository.seedEntry({
        conversationId: group.id,
        authorId: blocked,
      })
      await messagesRepository.seedMention(message.id, user)

      const entry = (await repository.findForUser(user)).find(
        (candidate) => candidate.id === group.id,
      )

      expect(entry?.mentionCount).toBe(0)
    })

    it('should count the messages of a room after its marker, or all without one', async () => {
      const [user, author] = [await seedUser(), await seedUser()]
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1003,
      })
      const first = await messagesRepository.seedEntry({
        conversationId: room.id,
        authorId: author,
      })
      await messagesRepository.seedEntry({
        conversationId: room.id,
        authorId: author,
      })
      const find = async () =>
        (await repository.findForUser(user)).find(
          (candidate) => candidate.id === room.id,
        )

      expect(await find()).toMatchObject({
        unreadCount: 2,
        lastReadMessageId: null,
        memberIds: [],
      })

      await repository.markRead(room, user, first.id)

      expect(await find()).toMatchObject({
        unreadCount: 1,
        lastReadMessageId: first.id,
      })
    })
    it('should count each conversation after its own marker', async () => {
      const [user, author] = [await seedUser(), await seedUser()]
      const read = await seedConversation()
      const unread = await seedConversation()
      const quiet = await seedConversation()
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1004,
      })
      await repository.seedMember(unread.id, user)
      await repository.seedMember(quiet.id, user)
      const seed = async (conversationId: number) =>
        await messagesRepository.seedEntry({ conversationId, authorId: author })
      const firstRead = await seed(read.id)
      await seed(read.id)
      await repository.seedMember(read.id, user, {
        lastReadMessageId: firstRead.id,
      })
      const mentioning = await seed(unread.id)
      await messagesRepository.seedMention(mentioning.id, user)
      await seed(unread.id)
      await seed(unread.id)
      const roomMessage = await seed(room.id)
      await messagesRepository.seedMention(roomMessage.id, author)

      const list = await repository.findForUser(user)
      const counts = (id: number) => {
        const entry = list.find((candidate) => candidate.id === id)
        return [entry?.unreadCount, entry?.mentionCount]
      }

      expect(counts(read.id)).toEqual([1, 0])
      expect(counts(unread.id)).toEqual([3, 1])
      expect(counts(quiet.id)).toEqual([0, 0])
      expect(counts(room.id)).toEqual([1, 0])
    })

    it('should cap the mention count like the unread count', async () => {
      const [user, author] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      await repository.seedMember(group.id, user)
      for (let index = 0; index < CHAT_UNREAD_CAP + 3; index++) {
        const message = await messagesRepository.seedEntry({
          conversationId: group.id,
          authorId: author,
        })
        await messagesRepository.seedMention(message.id, user)
      }

      const entry = (await repository.findForUser(user)).find(
        (candidate) => candidate.id === group.id,
      )

      expect(entry).toMatchObject({
        unreadCount: CHAT_UNREAD_CAP + 1,
        mentionCount: CHAT_UNREAD_CAP + 1,
      })
    })
    // The count stops one above the cap per conversation, which must not lose a mention older than the newest unread
    // messages, nor count a deleted one.
    it('should count a mention behind more unread messages than the cap and leave out the deleted ones', async () => {
      const [user, author] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      const other = await seedConversation()
      await repository.seedMember(group.id, user)
      await repository.seedMember(other.id, user)
      const seed = async (
        conversationId: number,
        options: { isMention?: boolean; isDeleted?: boolean } = {},
      ) => {
        const message = await messagesRepository.seedEntry({
          conversationId,
          authorId: author,
          ...(options.isDeleted
            ? { body: '', deletedAt: new Date('2025-10-10T11:00:00.000Z') }
            : {}),
        })
        if (options.isMention) {
          await messagesRepository.seedMention(message.id, user)
        }
      }
      await seed(group.id, { isMention: true })
      await seed(group.id, { isMention: true, isDeleted: true })
      for (let index = 0; index < CHAT_UNREAD_CAP + 20; index++) {
        await seed(group.id, { isDeleted: index % 10 === 0 })
      }
      await seed(other.id, { isMention: true, isDeleted: true })
      await seed(other.id)
      await seed(other.id, { isDeleted: true })

      const list = await repository.findForUser(user)
      const counts = (id: number) => {
        const entry = list.find((candidate) => candidate.id === id)
        return [entry?.unreadCount, entry?.mentionCount]
      }

      expect(counts(group.id)).toEqual([CHAT_UNREAD_CAP + 1, 1])
      expect(counts(other.id)).toEqual([1, 0])
    })
  })

  describe('findReadable', () => {
    it('should answer a room for everyone and a group or direct message for a member only', async () => {
      const [member, outsider, partner] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1004,
      })
      const group = await seedConversation()
      await repository.seedMember(group.id, member)
      const direct = await seedDirect(member, partner)

      expect((await repository.findReadable(room.id, outsider))?.id).toBe(
        room.id,
      )
      expect((await repository.findReadable(group.id, member))?.id).toBe(
        group.id,
      )
      expect(await repository.findReadable(group.id, outsider)).toBeNull()
      expect(await repository.findReadable(direct.id, outsider)).toBeNull()
      expect((await repository.findReadable(direct.id, partner))?.id).toBe(
        direct.id,
      )
      expect(await repository.findReadable(-1, member)).toBeNull()
    })
  })

  describe('findMemberIds', () => {
    it('should list the members', async () => {
      const [first, second] = [await seedUser(), await seedUser()]
      const group = await seedConversation()
      await repository.seedMember(group.id, second)
      await repository.seedMember(group.id, first)

      expect((await repository.findMemberIds(group.id)).sort()).toEqual(
        [first, second].sort(),
      )
    })
  })

  describe('findMembershipsOfUser', () => {
    it('should list the groups and direct messages of the user with their members, an unopened one too, but no room', async () => {
      const [user, opener, other] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const unopened = await seedDirect(opener, user)
      const group = await seedConversation()
      await repository.seedMember(group.id, user)
      await repository.seedMember(group.id, other)
      const room = await seedConversation({ kind: ChatConversationKind.ROOM })
      await repository.seedMember(room.id, user)
      const foreignGroup = await seedConversation()
      await repository.seedMember(foreignGroup.id, other)

      const memberships = await repository.findMembershipsOfUser(user)

      expect(
        memberships
          .map(({ conversationId, memberIds }) => ({
            conversationId,
            memberIds: [...memberIds].sort(),
          }))
          .sort((a, b) => a.conversationId - b.conversationId),
      ).toEqual(
        [
          { conversationId: unopened.id, memberIds: [opener, user].sort() },
          { conversationId: group.id, memberIds: [user, other].sort() },
        ].sort((a, b) => a.conversationId - b.conversationId),
      )
    })
  })

  describe('findOrCreateDirect', () => {
    it('should store the key with the smaller id first, whatever the order', async () => {
      const [first, second] = [await seedUser(), await seedUser()]
      const [low, high] = [first, second].sort((a, b) => a - b)

      const created = await repository.findOrCreateDirect(high, low)
      conversationIds.push(created.id)
      const found = await repository.findOrCreateDirect(low, high)

      expect(created).toMatchObject({
        kind: ChatConversationKind.DIRECT,
        directKey: `${low}:${high}`,
        name: null,
      })
      expect(found.id).toBe(created.id)
      expect(
        (await repository.findMembers(created.id)).map((m) => m.userId),
      ).toEqual([low, high])
    })

    it('should mark the open of the second user while the pair is empty', async () => {
      const [opener, partner] = [await seedUser(), await seedUser()]
      const created = await repository.findOrCreateDirect(opener, partner)
      conversationIds.push(created.id)

      const openedBefore = await repository.findMembers(created.id)
      expect(openedBefore.find((m) => m.userId === opener)?.openedAt).toEqual(
        expect.any(Date) as Date,
      )
      expect(
        openedBefore.find((m) => m.userId === partner)?.openedAt,
      ).toBeNull()

      await repository.findOrCreateDirect(partner, opener)

      const openedAfter = await repository.findMembers(created.id)
      expect(openedAfter.find((m) => m.userId === partner)?.openedAt).toEqual(
        expect.any(Date) as Date,
      )
      expect(
        (await repository.findForUser(partner)).map((entry) => entry.id),
      ).toContain(created.id)
    })

    it('should leave the open unmarked once the pair holds a message', async () => {
      const [opener, partner] = [await seedUser(), await seedUser()]
      const created = await repository.findOrCreateDirect(opener, partner)
      conversationIds.push(created.id)
      await messagesRepository.create({
        conversationId: created.id,
        authorId: opener,
        body: 'someMessage',
        replyToMessageId: null,
        mentionedUserIds: [],
      })

      await repository.findOrCreateDirect(partner, opener)

      const members = await repository.findMembers(created.id)
      expect(members.find((m) => m.userId === partner)?.openedAt).toBeNull()
    })

    describe('at the same time', () => {
      // transactions on their own connections, the shared client has a single one
      let pool: Pool
      let poolRepository: ChatConversationsRepository

      beforeAll(() => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 4,
        })
        poolRepository = new ChatConversationsRepository(
          drizzle({ client: pool }),
        )
      })

      afterAll(async () => {
        await pool.end()
      })

      it('should find the conversation a concurrent create made', async () => {
        const [first, second] = [await seedUser(), await seedUser()]

        const [one, other] = await Promise.all([
          poolRepository.findOrCreateDirect(first, second),
          poolRepository.findOrCreateDirect(second, first),
        ])
        conversationIds.push(one.id, other.id)

        expect(other.id).toBe(one.id)
        const rows = await repository.findByDirectKeyForTest(
          `${Math.min(first, second)}:${Math.max(first, second)}`,
        )
        expect(rows).toHaveLength(1)
        expect(await repository.findMemberIds(one.id)).toHaveLength(2)
        // Whichever create lost, both users opened the pair.
        const members = await repository.findMembers(one.id)
        expect(members.map((m) => m.openedAt)).toEqual([
          expect.any(Date) as Date,
          expect.any(Date) as Date,
        ])
      })
    })
  })

  describe('createGroup', () => {
    it('should make the owner a member without doubling them', async () => {
      const [owner, member] = [await seedUser(), await seedUser()]

      const id = await repository.createGroup(owner, 'someName', [
        member,
        owner,
        member,
      ])
      conversationIds.push(id)

      expect(await repository.findEntry(id)).toMatchObject({
        kind: ChatConversationKind.GROUP,
        name: 'someName',
        ownerId: owner,
      })
      expect((await repository.findMemberIds(id)).sort()).toEqual(
        [owner, member].sort(),
      )
    })
  })

  describe('editGroup', () => {
    it('should rename and replace the members but keep the owner and the kept members', async () => {
      const [owner, kept, dropped, added] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const group = await seedConversation({ ownerId: owner })
      await repository.seedMember(group.id, owner)
      await repository.seedMember(group.id, kept, { lastReadMessageId: 7 })
      await repository.seedMember(group.id, dropped)

      await repository.editGroup(group.id, {
        name: 'renamed',
        memberIds: [kept, added],
      })

      expect((await repository.findEntry(group.id))?.name).toBe('renamed')
      const members = await repository.findMembers(group.id)
      expect(members.map((member) => member.userId).sort()).toEqual(
        [owner, kept, added].sort(),
      )
      expect(
        members.find((member) => member.userId === kept)?.lastReadMessageId,
      ).toBe(7)
    })

    it('should keep the members when only the name changes', async () => {
      const owner = await seedUser()
      const group = await seedConversation({ ownerId: owner })
      await repository.seedMember(group.id, owner)

      await repository.editGroup(group.id, { name: 'renamed' })

      expect(await repository.findMemberIds(group.id)).toEqual([owner])
    })
  })

  describe('while a member is being removed', () => {
    // the removal and the write each need a connection of their own
    let pool: Pool
    let poolDb: ReturnType<typeof drizzle>

    beforeAll(() => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 2,
      })
      poolDb = drizzle({ client: pool })
    })

    afterAll(async () => {
      await pool.end()
    })

    // Starts the write while the removal holds the removed user's row and lets the removal commit afterwards.
    const writeDuringRemoval = async (
      removedId: number,
      write: (poolRepository: ChatConversationsRepository) => Promise<unknown>,
    ) => {
      const writing: { result?: Promise<unknown> } = {}
      const removal = new UsersRepository(poolDb).remove(
        removedId,
        async () => {
          writing.result = write(new ChatConversationsRepository(poolDb)).catch(
            (error: unknown) => error,
          )
          await new Promise((resolve) => setTimeout(resolve, 500))
        },
        async (transaction) => {
          await new ChatConversationsRepository(poolDb).removeOfUser(
            removedId,
            transaction,
          )
        },
      )
      expect(await removal).toBe('removed')
      return await writing.result
    }

    it('should refuse a direct message with the removed partner', async () => {
      const [opener, partner] = [await seedUser(), await seedUser()]

      const result = await writeDuringRemoval(partner, (poolRepository) =>
        poolRepository.findOrCreateDirect(opener, partner),
      )

      expect(result).toBeInstanceOf(ChatMemberGone)
      expect(
        await repository.findByDirectKeyForTest(
          `${Math.min(opener, partner)}:${Math.max(opener, partner)}`,
        ),
      ).toEqual([])
    })

    it('should refuse a group with the removed member and create nothing', async () => {
      const [owner, member] = [await seedUser(), await seedUser()]
      const before = await repository.findForUser(owner)

      const result = await writeDuringRemoval(member, (poolRepository) =>
        poolRepository.createGroup(owner, 'someName', [member]),
      )

      expect(result).toBeInstanceOf(ChatMemberGone)
      expect(await repository.findForUser(owner)).toEqual(before)
    })

    it('should refuse to add the removed member to a group without deadlocking', async () => {
      const [owner, added] = [await seedUser(), await seedUser()]
      const group = await seedConversation({ ownerId: owner, name: 'before' })
      await repository.seedMember(group.id, owner)

      const result = await writeDuringRemoval(added, (poolRepository) =>
        poolRepository.editGroup(group.id, {
          name: 'renamed',
          memberIds: [added],
        }),
      )

      expect(result).toBeInstanceOf(ChatMemberGone)
      expect((await repository.findEntry(group.id))?.name).toBe('before')
      expect(await repository.findMemberIds(group.id)).toEqual([owner])
    })
  })

  describe('leave', () => {
    it('should hand a group to the longest member when the owner leaves, and delete it with the last', async () => {
      const [owner, longest, newest] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const group = await seedConversation({ ownerId: owner })
      await repository.seedMember(group.id, owner, {
        joinedAt: new Date('2025-10-10T09:00:00.000Z'),
      })
      await repository.seedMember(group.id, newest, {
        joinedAt: new Date('2025-10-10T12:00:00.000Z'),
      })
      await repository.seedMember(group.id, longest, {
        joinedAt: new Date('2025-10-10T10:00:00.000Z'),
      })

      expect(await repository.leave(group.id, owner)).toEqual({
        outcome: 'left',
        ownerId: longest,
      })
      expect((await repository.findEntry(group.id))?.ownerId).toBe(longest)

      expect(await repository.leave(group.id, newest)).toEqual({
        outcome: 'left',
        ownerId: longest,
      })

      expect(await repository.leave(group.id, longest)).toEqual({
        outcome: 'deleted',
      })
      expect(await repository.findEntry(group.id)).toBeNull()
    })

    it('should record who left a feature group, keep it with no owner and keep it when it empties', async () => {
      const [first, second] = [await seedUser(), await seedUser()]
      const group = await seedConversation({
        ownerFeature: 'tournament',
        ownerFeatureId: 1,
      })
      await repository.seedMember(group.id, first)
      await repository.seedMember(group.id, second)

      expect(await repository.leave(group.id, first)).toEqual({
        outcome: 'left',
        ownerId: null,
      })
      expect(await repository.leave(group.id, second)).toEqual({
        outcome: 'left',
        ownerId: null,
      })

      expect((await repository.findEntry(group.id))?.ownerId).toBeNull()
      expect(await repository.findMemberIds(group.id)).toEqual([])
      expect((await repository.findLeaverIds(group.id)).sort()).toEqual(
        [first, second].sort(),
      )
    })

    it('should write no leave record for a group without a feature', async () => {
      const [owner, member] = [await seedUser(), await seedUser()]
      const group = await seedConversation({ ownerId: owner })
      await repository.seedMember(group.id, owner)
      await repository.seedMember(group.id, member)

      await repository.leave(group.id, member)

      expect(await repository.findLeaverIds(group.id)).toEqual([])
    })

    describe('while the leaver is being removed', () => {
      // the removal and the leave each need a connection of their own
      let pool: Pool
      let poolDb: ReturnType<typeof drizzle>

      beforeAll(() => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 2,
        })
        poolDb = drizzle({ client: pool })
      })

      afterAll(async () => {
        await pool.end()
      })

      it('should neither deadlock nor fail when the group is a feature group', async () => {
        const [leaver, other] = [await seedUser(), await seedUser()]
        const group = await seedConversation({
          ownerFeature: 'tournament',
          ownerFeatureId: 1,
        })
        await repository.seedMember(group.id, leaver)
        await repository.seedMember(group.id, other)
        const leaving: { result?: Promise<unknown> } = {}

        // The leave deletes the leaver's member row while the removal holds the leaver's row, and the removal's
        // cascade then deletes that member row.
        const removal = new UsersRepository(poolDb).remove(
          leaver,
          async () => {
            leaving.result = new ChatConversationsRepository(poolDb).leave(
              group.id,
              leaver,
            )
            await new Promise((resolve) => setTimeout(resolve, 500))
          },
          async (transaction) => {
            await new ChatConversationsRepository(poolDb).removeOfUser(
              leaver,
              transaction,
            )
          },
        )

        expect(await removal).toBe('removed')
        expect(await leaving.result).toEqual({ outcome: 'leaverRemoved' })
        expect(await repository.findMemberIds(group.id)).toEqual([other])
        expect(await repository.findLeaverIds(group.id)).toEqual([])
      })
    })
  })

  describe('markRead', () => {
    it('should never move the read marker backwards', async () => {
      const user = await seedUser()
      const group = await seedConversation()
      await repository.seedMember(group.id, user)
      const readOf = async () =>
        (await repository.findMembers(group.id)).at(0)?.lastReadMessageId

      await repository.markRead(group, user, 10)
      expect(await readOf()).toBe(10)

      await repository.markRead(group, user, 4)
      expect(await readOf()).toBe(10)

      await repository.markRead(group, user, 12)
      expect(await readOf()).toBe(12)
    })

    it('should give a reader of a room a row, but bring no removed member of a group or direct message back', async () => {
      const [user, partner] = [await seedUser(), await seedUser()]
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1010,
      })
      const group = await seedConversation()
      const direct = await repository.seedDirect(partner, await seedUser())
      conversationIds.push(direct.id)

      await repository.markRead(room, user, 3)
      await repository.markRead(group, user, 3)
      await repository.markRead(direct, user, 3)

      expect(
        (await repository.findMembers(room.id)).map((member) => [
          member.userId,
          member.lastReadMessageId,
        ]),
      ).toEqual([[user, 3]])
      expect(await repository.findMembers(group.id)).toEqual([])
      expect(
        (await repository.findMembers(direct.id)).map(
          (member) => member.userId,
        ),
      ).not.toContain(user)
    })

    it('should answer false for a room deleted after it was read', async () => {
      const user = await seedUser()
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1011,
      })
      await repository.deleteEntries([room.id])

      expect(await repository.markRead(room, user, 3)).toBe(false)
      expect(await repository.findMembers(room.id)).toEqual([])
    })

    it('should answer false for a reader removed after the read was checked', async () => {
      const user = await seedUser()
      const room = await seedConversation({
        kind: ChatConversationKind.ROOM,
        position: 1012,
      })
      await usersRepository.deleteEntry(user)

      expect(await repository.markRead(room, user, 3)).toBe(false)
      expect(await repository.findMembers(room.id)).toEqual([])
    })

    it('should answer true once the marker moved', async () => {
      const user = await seedUser()
      const group = await seedConversation()
      await repository.seedMember(group.id, user)

      expect(await repository.markRead(group, user, 3)).toBe(true)
    })
  })

  describe('rooms', () => {
    it('should create a room at the end, rename, reorder and remove it', async () => {
      const first = await repository.createRoom('first', false)
      const second = await repository.createRoom('second', true)
      conversationIds.push(first, second)
      const own = async () =>
        (await repository.findRooms())
          .filter((room) => [first, second].includes(room.id))
          .map((room) => room.id)

      expect(await own()).toEqual([first, second])
      expect((await repository.findEntry(second))?.position).toBeGreaterThan(
        (await repository.findEntry(first))?.position ?? Infinity,
      )

      await repository.reorderRooms([second, first])
      expect(await own()).toEqual([second, first])

      await repository.editRoom(first, { name: 'renamed', isReadOnly: false })
      expect((await repository.findEntry(first))?.name).toBe('renamed')

      expect((await repository.removeRoom(first)).isRemoved).toBe(true)
      expect((await repository.removeRoom(first)).isRemoved).toBe(false)
    })

    it('should not rename or remove a group as a room', async () => {
      const group = await seedConversation({ name: 'someGroup' })

      await repository.editRoom(group.id, { name: 'renamed', isReadOnly: true })

      expect((await repository.findEntry(group.id))?.name).toBe('someGroup')
      expect((await repository.findEntry(group.id))?.isReadOnly).toBe(false)
      expect((await repository.removeRoom(group.id)).isRemoved).toBe(false)
    })

    it('should store and list isReadOnly of a room', async () => {
      const room = await repository.createRoom('news', true)
      conversationIds.push(room)
      const user = await seedUser()

      expect((await repository.findEntry(room))?.isReadOnly).toBe(true)
      const listed = (await repository.findForUser(user)).find(
        (entry) => entry.id === room,
      )
      expect(listed?.isReadOnly).toBe(true)

      await repository.editRoom(room, { name: 'news', isReadOnly: false })
      expect((await repository.findEntry(room))?.isReadOnly).toBe(false)
    })

    describe('announcementsChatRoomId', () => {
      const SETTING = 'announcementsChatRoomId'
      const setSetting = async (value: string) => {
        await drizzleSetup.db
          .insert(settingsTable)
          .values({ name: SETTING, value })
          .execute()
      }
      const readSetting = async () =>
        (
          await drizzleSetup.db
            .select()
            .from(settingsTable)
            .where(eq(settingsTable.name, SETTING))
            .execute()
        ).at(0)?.value
      afterEach(async () => {
        await drizzleSetup.db
          .delete(settingsTable)
          .where(eq(settingsTable.name, SETTING))
          .execute()
      })

      it('should clear announcementsChatRoomId when its room becomes writable', async () => {
        const room = await repository.createRoom('news', true)
        conversationIds.push(room)
        await setSetting(String(room))

        const kept = await repository.editRoom(room, {
          name: 'news',
          isReadOnly: true,
        })
        expect(kept.isAnnouncementsRoomCleared).toBe(false)
        expect(await readSetting()).toBe(String(room))

        const cleared = await repository.editRoom(room, {
          name: 'news',
          isReadOnly: false,
        })
        expect(cleared.isAnnouncementsRoomCleared).toBe(true)
        expect(await readSetting()).toBe('')
      })

      it('should keep announcementsChatRoomId of another room', async () => {
        const room = await repository.createRoom('news', true)
        conversationIds.push(room)
        await setSetting(String(room + 1000))

        await repository.editRoom(room, { name: 'news', isReadOnly: false })

        expect(await readSetting()).toBe(String(room + 1000))
      })

      it('should clear announcementsChatRoomId of the removed room', async () => {
        const room = await repository.createRoom('news', true)
        await setSetting(String(room))

        expect(await repository.removeRoom(room)).toEqual({
          isRemoved: true,
          isAnnouncementsRoomCleared: true,
        })

        expect(await readSetting()).toBe('')
      })
    })
  })

  describe('removeOfUser', () => {
    it('should delete the direct messages of the user and hand over their groups', async () => {
      const [user, partner, longest, newest] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const direct = await seedDirect(user, partner)
      const ownedGroup = await seedConversation({ ownerId: user })
      await repository.seedMember(ownedGroup.id, user, {
        joinedAt: new Date('2025-10-10T09:00:00.000Z'),
      })
      await repository.seedMember(ownedGroup.id, newest, {
        joinedAt: new Date('2025-10-10T12:00:00.000Z'),
      })
      await repository.seedMember(ownedGroup.id, longest, {
        joinedAt: new Date('2025-10-10T10:00:00.000Z'),
      })
      const aloneGroup = await seedConversation({ ownerId: user })
      await repository.seedMember(aloneGroup.id, user)
      const foreignGroup = await seedConversation({ ownerId: partner })
      await repository.seedMember(foreignGroup.id, partner)
      await repository.seedMember(foreignGroup.id, user)

      const affected = await repository.removeOfUser(user)

      expect(affected.sort()).toEqual(
        [direct.id, ownedGroup.id, aloneGroup.id].sort(),
      )
      expect(await repository.findEntry(direct.id)).toBeNull()
      expect(await repository.findEntry(aloneGroup.id)).toBeNull()
      expect((await repository.findEntry(ownedGroup.id))?.ownerId).toBe(longest)
      expect((await repository.findMemberIds(ownedGroup.id)).sort()).toEqual(
        [longest, newest].sort(),
      )
      expect((await repository.findEntry(foreignGroup.id))?.ownerId).toBe(
        partner,
      )
    })

    it('should leave the chat when the transaction it joins is rolled back', async () => {
      const [user, partner] = [await seedUser(), await seedUser()]
      const direct = await seedDirect(user, partner)
      const rolledBack = new Error('rolled back')

      await expect(
        drizzleSetup.db.transaction(async (transaction) => {
          await repository.removeOfUser(user, transaction)
          throw rolledBack
        }),
      ).rejects.toBe(rolledBack)

      expect(await repository.findEntry(direct.id)).not.toBeNull()
    })
  })
})
