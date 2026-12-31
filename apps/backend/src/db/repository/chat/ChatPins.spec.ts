import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import {
  CHAT_PIN_LIMIT,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import ChatMessagesTestRepository from '~/tests/db/repositories/ChatMessagesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import chatMessagesTable from '../../schema/chat/chatMessages'
import UsersRepository from '../Users'
import ChatConversationsRepository from './ChatConversations'
import ChatPinsRepository from './ChatPins'

describe('ChatPinsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatPinsRepository
  let messagesRepository: ChatMessagesTestRepository
  let conversationsRepository: ChatConversationsTestRepository
  let usersRepository: UsersTestRepository
  let authorId: number
  let pinnerId: number
  let permissionGroupId: number
  const userIds: number[] = []
  const conversationIds: number[] = []

  const seedConversation = async () => {
    const conversation = await conversationsRepository.seedEntry()
    conversationIds.push(conversation.id)
    return conversation.id
  }

  const seedMessage = async (conversationId: number, body = 'hello') =>
    (await messagesRepository.seedEntry({ conversationId, authorId, body })).id

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatPinsRepository(drizzleSetup.db)
    messagesRepository = new ChatMessagesTestRepository(drizzleSetup.db)
    conversationsRepository = new ChatConversationsTestRepository(
      drizzleSetup.db,
    )
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
    const author = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      nickname: 'author',
    })
    const pinner = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      nickname: 'pinner',
    })
    authorId = author.id
    pinnerId = pinner.id
    userIds.push(author.id, pinner.id)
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

  it('pins a message', async () => {
    const conversationId = await seedConversation()
    const messageId = await seedMessage(conversationId, 'pin me')

    const result = await repository.pin(conversationId, messageId, pinnerId)
    const pins = await repository.findForConversation(conversationId)

    expect(result).toBe('pinned')
    expect(pins).toEqual([
      {
        messageId,
        body: 'pin me',
        authorId,
        authorName: 'author',
        pinnedAt: expect.any(String) as string,
        pinnedByName: 'pinner',
      },
    ])
  })

  it('lists the newest pin first', async () => {
    const conversationId = await seedConversation()
    const first = await seedMessage(conversationId)
    const second = await seedMessage(conversationId)

    await repository.pin(conversationId, first, pinnerId)
    await repository.pin(conversationId, second, pinnerId)
    const pins = await repository.findForConversation(conversationId)

    expect(pins.map((pin) => pin.messageId)).toEqual([second, first])
  })

  it('pinning a pinned message changes nothing', async () => {
    const conversationId = await seedConversation()
    const messageId = await seedMessage(conversationId)
    await repository.pin(conversationId, messageId, pinnerId)

    const result = await repository.pin(conversationId, messageId, authorId)
    const pins = await repository.findForConversation(conversationId)

    expect(result).toBe('already')
    expect(pins).toHaveLength(1)
    expect(pins.at(0)?.pinnedByName).toBe('pinner')
  })

  it('refuses a sixth pin', async () => {
    const conversationId = await seedConversation()
    for (let index = 0; index < CHAT_PIN_LIMIT; index++) {
      const messageId = await seedMessage(conversationId)
      await repository.pin(conversationId, messageId, pinnerId)
    }
    const sixth = await seedMessage(conversationId)

    const result = await repository.pin(conversationId, sixth, pinnerId)
    const pins = await repository.findForConversation(conversationId)

    expect(result).toBe('limit')
    expect(pins).toHaveLength(CHAT_PIN_LIMIT)
  })

  it('counts the pins of each conversation on its own', async () => {
    const full = await seedConversation()
    for (let index = 0; index < CHAT_PIN_LIMIT; index++) {
      await repository.pin(full, await seedMessage(full), pinnerId)
    }
    const other = await seedConversation()

    const result = await repository.pin(
      other,
      await seedMessage(other),
      pinnerId,
    )

    expect(result).toBe('pinned')
  })

  it('unpins', async () => {
    const conversationId = await seedConversation()
    const messageId = await seedMessage(conversationId)
    await repository.pin(conversationId, messageId, pinnerId)

    const first = await repository.unpin(messageId)
    const second = await repository.unpin(messageId)

    expect(first).toBe(true)
    expect(second).toBe(false)
    expect(await repository.findForConversation(conversationId)).toEqual([])
  })

  it('refuses to pin a deleted message', async () => {
    const conversationId = await seedConversation()
    const messageId = (
      await messagesRepository.seedEntry({
        conversationId,
        authorId,
        deletedAt: new Date(),
      })
    ).id

    const result = await repository.pin(conversationId, messageId, pinnerId)

    expect(result).toBe('deleted')
    expect(await repository.findForConversation(conversationId)).toEqual([])
  })

  it('leaves the pin of a deleted message out of the list', async () => {
    const conversationId = await seedConversation()
    const kept = await seedMessage(conversationId)
    const deleted = await seedMessage(conversationId)
    await repository.pin(conversationId, kept, pinnerId)
    await repository.pin(conversationId, deleted, pinnerId)

    await drizzleSetup.db
      .update(chatMessagesTable)
      .set({ deletedAt: new Date() })
      .where(eq(chatMessagesTable.id, deleted))
      .execute()
    const pins = await repository.findForConversation(conversationId)

    expect(pins.map((pin) => pin.messageId)).toEqual([kept])
  })

  it('removes the pin when the message row is deleted', async () => {
    const conversationId = await seedConversation()
    const messageId = await seedMessage(conversationId)
    await repository.pin(conversationId, messageId, pinnerId)

    await drizzleSetup.db
      .delete(chatMessagesTable)
      .where(eq(chatMessagesTable.id, messageId))
      .execute()

    expect(await repository.findForConversation(conversationId)).toEqual([])
  })

  describe('pin while the pinner is being removed', () => {
    // the removal and the pin each need a connection of their own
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

    it('should neither deadlock nor fail when the pin is in a direct message of the pinner', async () => {
      const removed = await usersRepository.seedEntry({
        permissionGroupId,
        nickname: 'removed',
      })
      const conversation = await conversationsRepository.seedEntry({
        kind: ChatConversationKind.DIRECT,
        name: null,
        directKey: `${Math.min(authorId, removed.id)}:${Math.max(authorId, removed.id)}`,
      })
      conversationIds.push(conversation.id)
      await conversationsRepository.seedMember(conversation.id, authorId)
      await conversationsRepository.seedMember(conversation.id, removed.id)
      const messageId = await seedMessage(conversation.id)
      const pinning: { result?: Promise<unknown> } = {}

      // The pin locks the conversation while the removal holds the pinner's row, and the removal then deletes the
      // direct message.
      const removal = new UsersRepository(poolDb).remove(
        removed.id,
        async () => {
          pinning.result = new ChatPinsRepository(poolDb).pin(
            conversation.id,
            messageId,
            removed.id,
          )
          await new Promise((resolve) => setTimeout(resolve, 500))
        },
        async (transaction) => {
          await new ChatConversationsRepository(poolDb).removeOfUser(
            removed.id,
            transaction,
          )
        },
      )

      expect(await removal).toBe('removed')
      expect(await pinning.result).toBe('notFound')
      expect(await repository.findForConversation(conversation.id)).toEqual([])
    })
  })
})
