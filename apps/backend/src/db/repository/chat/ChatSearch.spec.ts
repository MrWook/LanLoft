import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import {
  CHAT_SEARCH_PAGE_LIMIT,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksTestRepository from '~/tests/db/repositories/ChatBlocksTest'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import ChatMessagesTestRepository from '~/tests/db/repositories/ChatMessagesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import ChatSearchRepository from './ChatSearch'

describe('ChatSearchRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatSearchRepository
  let messagesRepository: ChatMessagesTestRepository
  let conversationsRepository: ChatConversationsTestRepository
  let blocksRepository: ChatBlocksTestRepository
  let usersRepository: UsersTestRepository
  let viewerId: number
  let otherId: number
  const userIds: number[] = []
  const conversationIds: number[] = []

  // A term no other spec's rows hold, as the chat specs share their tables.
  const uniqueTerm = () => `zq${randomUUID().slice(0, 8)}`

  const seedConversation = async (
    kind: ChatConversationKind,
    name: string | null = 'someName',
  ) => {
    const conversation = await conversationsRepository.seedEntry({ kind, name })
    conversationIds.push(conversation.id)
    return conversation.id
  }

  const seedMessage = async (
    conversationId: number,
    body: string,
    authorId = otherId,
  ) =>
    (await messagesRepository.seedEntry({ conversationId, authorId, body })).id

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatSearchRepository(drizzleSetup.db)
    messagesRepository = new ChatMessagesTestRepository(drizzleSetup.db)
    conversationsRepository = new ChatConversationsTestRepository(
      drizzleSetup.db,
    )
    blocksRepository = new ChatBlocksTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    const viewer = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      nickname: 'viewer',
    })
    const other = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      nickname: 'other',
    })
    viewerId = viewer.id
    otherId = other.id
    userIds.push(viewer.id, other.id)
  })

  afterEach(async () => {
    await conversationsRepository.deleteEntries(conversationIds)
    conversationIds.length = 0
    await blocksRepository.deleteOfUsers(userIds)
  })

  afterAll(async () => {
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('finds a message in a chat room', async () => {
    const term = uniqueTerm()
    const roomId = await seedConversation(ChatConversationKind.ROOM, 'general')
    const messageId = await seedMessage(roomId, `meet at ${term} now`)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.messages).toEqual([
      {
        id: messageId,
        conversationId: roomId,
        conversationKind: ChatConversationKind.ROOM,
        conversationName: 'general',
        authorId: otherId,
        authorName: 'other',
        createdAt: '2025-10-10T10:00:00.000Z',
        body: `meet at ${term} now`,
      },
    ])
  })

  it('returns no message or name of a chat group the viewer is not a member of', async () => {
    const term = uniqueTerm()
    const groupId = await seedConversation(
      ChatConversationKind.GROUP,
      `secret ${term}`,
    )
    await conversationsRepository.seedMember(groupId, otherId)
    await seedMessage(groupId, `hidden ${term}`)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.groups).toEqual([])
    expect(result.messages).toEqual([])
  })

  it('finds the messages of a chat group the viewer is in', async () => {
    const term = uniqueTerm()
    const groupId = await seedConversation(
      ChatConversationKind.GROUP,
      `raid ${term}`,
    )
    await conversationsRepository.seedMember(groupId, viewerId)
    const messageId = await seedMessage(groupId, `hello ${term}`)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.groups).toEqual([{ id: groupId, name: `raid ${term}` }])
    expect(result.messages.map((message) => message.id)).toEqual([messageId])
    expect(result.messages.at(0)?.conversationName).toBe(`raid ${term}`)
  })

  it('names a direct message after the partner and hides one that is not listed yet', async () => {
    const term = uniqueTerm()
    const listed = await conversationsRepository.seedDirect(viewerId, otherId)
    conversationIds.push(listed.id)
    const listedMessage = await seedMessage(listed.id, `dm ${term}`)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.messages).toEqual([
      expect.objectContaining({
        id: listedMessage,
        conversationKind: ChatConversationKind.DIRECT,
        conversationName: 'other',
      }) as unknown,
    ])
  })

  it('leaves out a direct message that is not listed for the viewer', async () => {
    const term = uniqueTerm()
    // The other user opened it and nothing was written, so the viewer doesn't list it.
    const direct = await conversationsRepository.seedDirect(otherId, viewerId)
    conversationIds.push(direct.id)
    await seedMessage(direct.id, `dm ${term}`)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.messages).toEqual([])
  })

  it('leaves out messages of a blocked author', async () => {
    const term = uniqueTerm()
    const roomId = await seedConversation(ChatConversationKind.ROOM)
    await seedMessage(roomId, `blocked ${term}`, otherId)
    const ownId = await seedMessage(roomId, `own ${term}`, viewerId)
    await blocksRepository.block(viewerId, otherId)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.messages.map((message) => message.id)).toEqual([ownId])
  })

  it('leaves out deleted messages', async () => {
    const term = uniqueTerm()
    const roomId = await seedConversation(ChatConversationKind.ROOM)
    await messagesRepository.seedEntry({
      conversationId: roomId,
      authorId: otherId,
      body: `gone ${term}`,
      deletedAt: new Date('2025-10-10T11:00:00.000Z'),
    })

    const result = await repository.search(viewerId, term, undefined)

    expect(result.messages).toEqual([])
  })

  it('finds a user by nickname', async () => {
    const term = uniqueTerm()
    const other = await usersRepository.findById(otherId)
    const found = await usersRepository.seedEntry({
      permissionGroupId: other?.permissionGroupId,
      nickname: `Nick ${term}`,
    })
    userIds.push(found.id)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.users).toEqual([{ id: found.id, nickname: `Nick ${term}` }])
  })

  it('leaves out a blocked user from the users', async () => {
    const term = uniqueTerm()
    const other = await usersRepository.findById(otherId)
    const found = await usersRepository.seedEntry({
      permissionGroupId: other?.permissionGroupId,
      nickname: `Nick ${term}`,
    })
    userIds.push(found.id)
    await blocksRepository.block(viewerId, found.id)

    const result = await repository.search(viewerId, term, undefined)

    expect(result.users).toEqual([])
  })

  it('matches a percent sign literally', async () => {
    const term = uniqueTerm()
    const roomId = await seedConversation(ChatConversationKind.ROOM)
    const hit = await seedMessage(roomId, `${term} 100% sure`)
    await seedMessage(roomId, `${term} 1000 sure`)

    const result = await repository.search(viewerId, '0% s', undefined)

    expect(result.messages.map((message) => message.id)).toContain(hit)
    expect(result.messages.map((message) => message.body)).not.toContain(
      `${term} 1000 sure`,
    )
  })

  it('pages with before by 20 and leaves users and groups to the first page', async () => {
    const term = uniqueTerm()
    const roomId = await seedConversation(ChatConversationKind.ROOM)
    const ids: number[] = []
    for (let index = 0; index < CHAT_SEARCH_PAGE_LIMIT + 2; index++) {
      ids.push(await seedMessage(roomId, `${term} ${index}`))
    }
    const other = await usersRepository.findById(otherId)
    const found = await usersRepository.seedEntry({
      permissionGroupId: other?.permissionGroupId,
      nickname: `Nick ${term}`,
    })
    userIds.push(found.id)

    const first = await repository.search(viewerId, term, undefined)
    const lastOfFirst = first.messages.at(-1)
    const second = await repository.search(viewerId, term, lastOfFirst?.id)

    expect(first.messages.map((message) => message.id)).toEqual(
      ids.slice(2).reverse(),
    )
    expect(first.users).toHaveLength(1)
    expect(second.messages.map((message) => message.id)).toEqual([
      ids[1],
      ids[0],
    ])
    expect(second.users).toEqual([])
    expect(second.groups).toEqual([])
  })
})
