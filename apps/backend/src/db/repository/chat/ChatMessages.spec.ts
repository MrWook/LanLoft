import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import {
  CHAT_REACTION_EMOJI_LIMIT,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import ChatMessagesTestRepository from '~/tests/db/repositories/ChatMessagesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import UsersRepository from '../Users'
import ChatConversationsRepository from './ChatConversations'
import ChatMessagesRepository from './ChatMessages'

describe('ChatMessagesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatMessagesTestRepository
  let conversationsRepository: ChatConversationsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  const userIds: number[] = []
  const conversationIds: number[] = []

  const seedUser = async (
    nickname: string | null = 'someNick',
    username?: string,
  ) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      nickname,
      ...(username ? { username } : {}),
    })
    userIds.push(user.id)
    return user.id
  }

  const seedConversation = async (
    overwriteEntry?: Parameters<typeof conversationsRepository.seedEntry>[0],
  ) => {
    const conversation = await conversationsRepository.seedEntry(overwriteEntry)
    conversationIds.push(conversation.id)
    return conversation.id
  }

  // Emojis that are plain letters keep the specs readable, the column takes any text.
  const emojiOf = (index: number) => `e${index}`

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatMessagesTestRepository(drizzleSetup.db)
    conversationsRepository = new ChatConversationsTestRepository(
      drizzleSetup.db,
    )
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterEach(async () => {
    await conversationsRepository.deleteEntries(conversationIds)
    conversationIds.length = 0
  })

  afterAll(async () => {
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  describe('findPage', () => {
    it('should page before and after an id, oldest first', async () => {
      const author = await seedUser()
      const conversationId = await seedConversation()
      const ids: number[] = []
      for (let index = 0; index < 6; index++) {
        const message = await repository.seedEntry({
          conversationId,
          authorId: author,
          body: `message ${index}`,
        })
        ids.push(message.id)
      }
      const pageIds = async (query: {
        before?: number
        after?: number
        limit: number
      }) =>
        (await repository.findPage(conversationId, query, author)).map(
          (message) => message.id,
        )

      expect(await pageIds({ limit: 3 })).toEqual(ids.slice(3))
      expect(await pageIds({ before: ids[3], limit: 2 })).toEqual(
        ids.slice(1, 3),
      )
      expect(await pageIds({ after: ids[2], limit: 2 })).toEqual(
        ids.slice(3, 5),
      )
      expect(await pageIds({ before: ids[0], limit: 5 })).toEqual([])
    })

    it('should load the messages around a message, a deleted one too', async () => {
      const author = await seedUser()
      const conversationId = await seedConversation()
      const ids: number[] = []
      for (let index = 0; index < 30; index++) {
        const message = await repository.seedEntry({
          conversationId,
          authorId: author,
          body: `message ${index}`,
        })
        ids.push(message.id)
      }
      const pageIds = async (around: number, limit: number) =>
        (
          await repository.findPage(conversationId, { around, limit }, author)
        ).map((message) => message.id)

      expect(await pageIds(ids[14], 10)).toEqual(ids.slice(9, 19))
      expect(await pageIds(ids[1], 10)).toEqual(ids.slice(0, 6))
      expect(await pageIds(ids[28], 10)).toEqual(ids.slice(23))
      expect(await pageIds(ids[14], 1)).toEqual([ids[14]])

      await repository.softDelete(ids[14])
      expect(await pageIds(ids[14], 10)).toEqual(ids.slice(9, 19))
    })

    it('should leave out the messages of other conversations', async () => {
      const author = await seedUser()
      const conversationId = await seedConversation()
      const otherId = await seedConversation()
      const own = await repository.seedEntry({
        conversationId,
        authorId: author,
      })
      await repository.seedEntry({ conversationId: otherId, authorId: author })

      const page = await repository.findPage(
        conversationId,
        { limit: 10 },
        author,
      )

      expect(page.map((message) => message.id)).toEqual([own.id])
    })
  })

  describe('toChatMessage', () => {
    it('should answer null for an unknown message', async () => {
      expect(await repository.toChatMessage(-1)).toBeNull()
    })

    it('should assemble the reply, reactions and mentions', async () => {
      const replierUsername = `replier-${randomUUID()}`
      const [author, replier, mentioned] = [
        await seedUser('Author'),
        await seedUser(null, replierUsername),
        await seedUser('Mentioned'),
      ]
      const conversationId = await seedConversation()
      const original = await repository.seedEntry({
        conversationId,
        authorId: author,
        body: 'first line\nsecond line',
      })
      const reply = await repository.seedEntry({
        conversationId,
        authorId: replier,
        body: 'an answer',
        replyToMessageId: original.id,
        editedAt: new Date('2025-10-10T11:00:00.000Z'),
      })
      await repository.seedReaction(reply.id, author, 'b')
      await repository.seedReaction(reply.id, mentioned, 'a')
      await repository.seedReaction(reply.id, author, 'a')
      await repository.seedMention(reply.id, mentioned)

      const message = await repository.toChatMessage(reply.id)

      expect(message).toEqual({
        id: reply.id,
        conversationId,
        authorId: replier,
        authorNickname: replierUsername,
        body: 'an answer',
        createdAt: '2025-10-10T10:00:00.000Z',
        editedAt: '2025-10-10T11:00:00.000Z',
        deletedAt: null,
        replyTo: {
          messageId: original.id,
          authorId: author,
          authorNickname: 'Author',
          firstLine: 'first line',
        },
        reactions: [
          { emoji: 'a', userIds: [author, mentioned].sort((x, y) => x - y) },
          { emoji: 'b', userIds: [author] },
        ],
        mentionedUserIds: [mentioned],
      })
    })

    it('should hide the first line of a deleted original', async () => {
      const author = await seedUser()
      const conversationId = await seedConversation()
      const original = await repository.seedEntry({
        conversationId,
        authorId: author,
        body: '',
        deletedAt: new Date('2025-10-10T11:00:00.000Z'),
      })
      const reply = await repository.seedEntry({
        conversationId,
        authorId: author,
        replyToMessageId: original.id,
      })

      const message = await repository.toChatMessage(reply.id)

      expect(message?.replyTo).toMatchObject({
        messageId: original.id,
        firstLine: null,
      })
    })
  })

  describe('create', () => {
    it('should store the message with its mentions, the last message id and the read marker of the author', async () => {
      const [author, mentioned] = [await seedUser(), await seedUser()]
      const conversationId = await seedConversation()
      await conversationsRepository.seedMember(conversationId, author)

      const created = await repository.create({
        conversationId,
        authorId: author,
        body: 'hello <@1>',
        replyToMessageId: null,
        mentionedUserIds: [mentioned, mentioned],
      })
      expect(created.status).toBe('created')
      const id = created.status === 'created' ? created.id : 0

      expect(await repository.findById(id)).toMatchObject({
        conversationId,
        authorId: author,
        body: 'hello <@1>',
        replyToMessageId: null,
        editedAt: null,
        deletedAt: null,
      })
      expect(
        (await repository.findMentions(id)).map((row) => row.userId),
      ).toEqual([mentioned])
      expect(
        (await conversationsRepository.findEntry(conversationId))
          ?.lastMessageId,
      ).toBe(id)
      expect(
        (await conversationsRepository.findMembers(conversationId)).at(0)
          ?.lastReadMessageId,
      ).toBe(id)
    })

    it('should give an author without a member row of a room a marker', async () => {
      const author = await seedUser()
      const conversationId = await seedConversation({
        kind: ChatConversationKind.ROOM,
      })

      const created = await repository.create({
        conversationId,
        authorId: author,
        body: 'hello',
        replyToMessageId: null,
        mentionedUserIds: [],
      })
      const id = created.status === 'created' ? created.id : 0

      expect(
        (await conversationsRepository.findMembers(conversationId)).map(
          (member) => [member.userId, member.lastReadMessageId],
        ),
      ).toEqual([[author, id]])
    })
  })

  describe('create after a removal', () => {
    it.each([ChatConversationKind.GROUP, ChatConversationKind.DIRECT])(
      'should refuse the message of an author removed from a %s after the check and bring no member row back',
      async (kind) => {
        const [author, other] = [await seedUser(), await seedUser()]
        const conversationId = await seedConversation({ kind })
        await conversationsRepository.seedMember(conversationId, other)
        // The author's row was there when the route checked it, and the removal deleted it before the write.

        const created = await repository.create({
          conversationId,
          authorId: author,
          body: 'hello',
          replyToMessageId: null,
          mentionedUserIds: [],
        })

        expect(created).toEqual({ status: 'notFound' })
        expect(
          await repository.findPage(conversationId, { limit: 50 }, other),
        ).toEqual([])
        expect(
          (await conversationsRepository.findMembers(conversationId)).map(
            (member) => member.userId,
          ),
        ).toEqual([other])
        expect(
          (await conversationsRepository.findEntry(conversationId))
            ?.lastMessageId,
        ).toBeNull()
      },
    )

    it('should answer notFound for a conversation removed meanwhile', async () => {
      const author = await seedUser()

      expect(
        await repository.create({
          conversationId: 2_000_000_000,
          authorId: author,
          body: 'hello',
          replyToMessageId: null,
          mentionedUserIds: [],
        }),
      ).toEqual({ status: 'notFound' })
    })
  })

  describe('create at the same time', () => {
    // transactions on their own connections, the shared client has a single one
    let pool: Pool
    let poolRepository: ChatMessagesRepository

    beforeAll(() => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      poolRepository = new ChatMessagesRepository(drizzle({ client: pool }))
    })

    afterAll(async () => {
      await pool.end()
    })

    it('should keep both messages when two are sent to one conversation at once', async () => {
      const [first, second] = [await seedUser(), await seedUser()]
      const conversationId = await seedConversation()
      await conversationsRepository.seedMember(conversationId, first)
      await conversationsRepository.seedMember(conversationId, second)

      // A single pair rarely meets the deadlock, so several rounds make it certain.
      for (let round = 0; round < 10; round++) {
        const results = await Promise.all(
          [first, second].map((authorId) =>
            poolRepository.create({
              conversationId,
              authorId,
              body: `round ${round}`,
              replyToMessageId: null,
              mentionedUserIds: [],
            }),
          ),
        )
        const ids = results.map((result) =>
          result.status === 'created' ? result.id : 0,
        )

        expect(ids).not.toContain(0)
        expect(
          (await conversationsRepository.findEntry(conversationId))
            ?.lastMessageId,
        ).toBe(Math.max(...ids))
      }

      expect(
        await repository.findPage(conversationId, { limit: 50 }, first),
      ).toHaveLength(20)
    })
  })

  describe('create while a user of the message is being removed', () => {
    // the removal and the send each need a connection of their own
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

    it.each([
      ['their own direct message', 'author'],
      ['a direct message with a mentioned partner', 'partner'],
    ] as const)(
      'should neither deadlock nor fail when a message goes into %s',
      async (_, removed) => {
        const [author, partner] = [await seedUser(), await seedUser()]
        const removedId = removed === 'author' ? author : partner
        const conversationId = await seedConversation({
          kind: ChatConversationKind.DIRECT,
          name: null,
          directKey: `${Math.min(author, partner)}:${Math.max(author, partner)}`,
        })
        await conversationsRepository.seedMember(conversationId, author)
        await conversationsRepository.seedMember(conversationId, partner)
        const sending: { result?: Promise<unknown> } = {}

        // The removal holds the user's row when the message starts, and the message's transaction takes its locks
        // while the removal waits, before the removal deletes the direct message.
        const removal = new UsersRepository(poolDb).remove(
          removedId,
          async () => {
            sending.result = new ChatMessagesRepository(poolDb).create({
              conversationId,
              authorId: author,
              body: 'hello <@partner>',
              replyToMessageId: null,
              mentionedUserIds: [partner],
            })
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
        expect(await sending.result).toEqual({ status: 'notFound' })
        expect(
          await conversationsRepository.findEntry(conversationId),
        ).toBeNull()
      },
    )

    it('should neither deadlock nor fail when the reacting user is removed meanwhile', async () => {
      const [reactor, partner] = [await seedUser(), await seedUser()]
      const conversationId = await seedConversation({
        kind: ChatConversationKind.DIRECT,
        name: null,
        directKey: `${Math.min(reactor, partner)}:${Math.max(reactor, partner)}`,
      })
      await conversationsRepository.seedMember(conversationId, reactor)
      await conversationsRepository.seedMember(conversationId, partner)
      const message = await repository.seedEntry({
        conversationId,
        authorId: partner,
      })
      const reacting: { result?: Promise<unknown> } = {}

      // The reaction locks the message while the removal holds the reactor's row, and the removal then deletes the
      // direct message with its messages.
      const removal = new UsersRepository(poolDb).remove(
        reactor,
        async () => {
          reacting.result = new ChatMessagesRepository(poolDb).addReaction(
            message.id,
            reactor,
            'e',
          )
          await new Promise((resolve) => setTimeout(resolve, 500))
        },
        async (transaction) => {
          await new ChatConversationsRepository(poolDb).removeOfUser(
            reactor,
            transaction,
          )
        },
      )

      expect(await removal).toBe('removed')
      expect(await reacting.result).toBe('notFound')
      expect(await conversationsRepository.findEntry(conversationId)).toBeNull()
    })
  })

  describe('edit', () => {
    it('should set the body and editedAt and keep the mentions', async () => {
      const [author, mentioned] = [await seedUser(), await seedUser()]
      const conversationId = await seedConversation()
      const message = await repository.seedEntry({
        conversationId,
        authorId: author,
      })
      await repository.seedMention(message.id, mentioned)

      await repository.edit(message.id, 'changed')

      const row = await repository.findById(message.id)
      expect(row?.body).toBe('changed')
      expect(row?.editedAt).toBeInstanceOf(Date)
      expect(await repository.findMentions(message.id)).toHaveLength(1)
    })
  })

  describe('softDelete', () => {
    it('should lose its reactions and mentions on delete and keep its place', async () => {
      const [author, other] = [await seedUser(), await seedUser()]
      const conversationId = await seedConversation()
      const message = await repository.seedEntry({
        conversationId,
        authorId: author,
        body: 'secret',
      })
      await repository.seedReaction(message.id, other, 'a')
      await repository.seedMention(message.id, other)

      await repository.softDelete(message.id)

      const row = await repository.findById(message.id)
      expect(row).toMatchObject({
        id: message.id,
        conversationId,
        authorId: author,
        body: '',
      })
      expect(row?.deletedAt).toBeInstanceOf(Date)
      expect(await repository.findReactionRows(message.id)).toEqual([])
      expect(await repository.findMentions(message.id)).toEqual([])
      expect(
        (await repository.findPage(conversationId, { limit: 10 }, author)).map(
          (entry) => entry.id,
        ),
      ).toEqual([message.id])
    })
  })

  describe('reactions', () => {
    it('should add, list and remove a reaction, and add the same one twice without a duplicate', async () => {
      const [author, other] = [await seedUser(), await seedUser()]
      const messageConversationId = await seedConversation()
      const message = await repository.seedEntry({
        conversationId: messageConversationId,
        authorId: author,
      })

      expect(await repository.addReaction(message.id, author, 'a')).toBe(
        'added',
      )
      expect(await repository.addReaction(message.id, author, 'a')).toBe(
        'added',
      )
      expect(await repository.addReaction(message.id, other, 'a')).toBe('added')

      expect(await repository.findReactions(message.id)).toEqual([
        { emoji: 'a', userIds: [author, other].sort((x, y) => x - y) },
      ])

      await repository.removeReaction(message.id, author, 'a')

      expect(await repository.findReactions(message.id)).toEqual([
        { emoji: 'a', userIds: [other] },
      ])
    })

    it('should keep emojis that differ in a variation selector apart', async () => {
      const author = await seedUser()
      const messageConversationId = await seedConversation()
      const message = await repository.seedEntry({
        conversationId: messageConversationId,
        authorId: author,
      })

      await repository.addReaction(message.id, author, '❤')
      await repository.addReaction(message.id, author, '❤️')

      expect(await repository.findReactions(message.id)).toHaveLength(2)
    })

    it('should refuse a new emoji at the limit but still take a known one', async () => {
      const [author, other] = [await seedUser(), await seedUser()]
      const messageConversationId = await seedConversation()
      const message = await repository.seedEntry({
        conversationId: messageConversationId,
        authorId: author,
      })
      for (let index = 0; index < CHAT_REACTION_EMOJI_LIMIT; index++) {
        await repository.seedReaction(message.id, author, emojiOf(index))
      }

      expect(await repository.addReaction(message.id, other, 'new')).toBe(
        'limit',
      )
      expect(await repository.addReaction(message.id, other, emojiOf(0))).toBe(
        'added',
      )
    })

    describe('at the same time', () => {
      // transactions on their own connections, the shared client has a single one
      let pool: Pool
      let poolRepository: ChatMessagesRepository

      beforeAll(() => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 4,
        })
        poolRepository = new ChatMessagesRepository(drizzle({ client: pool }))
      })

      afterAll(async () => {
        await pool.end()
      })

      it('should keep two reactions racing on one message at the limit', async () => {
        const [author, first, second] = [
          await seedUser(),
          await seedUser(),
          await seedUser(),
        ]
        const messageConversationId = await seedConversation()
        const message = await repository.seedEntry({
          conversationId: messageConversationId,
          authorId: author,
        })
        for (let index = 0; index < CHAT_REACTION_EMOJI_LIMIT - 1; index++) {
          await repository.seedReaction(message.id, author, emojiOf(index))
        }

        const results = await Promise.all([
          poolRepository.addReaction(message.id, first, 'racing one'),
          poolRepository.addReaction(message.id, second, 'racing two'),
        ])

        expect(results.filter((result) => result === 'added')).toHaveLength(1)
        expect(results.filter((result) => result === 'limit')).toHaveLength(1)
        expect(await repository.findReactions(message.id)).toHaveLength(
          CHAT_REACTION_EMOJI_LIMIT,
        )
      })
    })
  })
})
