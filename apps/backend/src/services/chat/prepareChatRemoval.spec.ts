import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import setupFastify from '~/tests/setup/setupFastify'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import prepareChatRemoval from './prepareChatRemoval'

describe('prepareChatRemoval', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatConversationsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  const userIds: number[] = []
  const conversationIds: number[] = []

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user.id
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatConversationsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterAll(async () => {
    await repository.deleteEntries(conversationIds)
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('announces an empty direct message to its opener when the partner who never opened it is removed', async () => {
    const [opener, partner] = [await seedUser(), await seedUser()]
    const direct = await repository.findOrCreateDirect(opener, partner)
    conversationIds.push(direct.id)
    const app: FastifyInstance = await setupFastify({ db: drizzleSetup.db })
    const { liveUpdates, prepare } = chatLiveUpdates()
    prepare(app)
    const sendToUsers = vi
      .spyOn(liveUpdates, 'sendToUsers')
      .mockReturnValue(undefined)

    const chat = await prepareChatRemoval(app, partner)
    await chat.remove(drizzleSetup.db)
    chat.announce()

    expect(sendToUsers).toHaveBeenCalledTimes(1)
    expect(sendToUsers).toHaveBeenCalledWith([opener], {
      kind: 'conversation.changed',
      conversationId: direct.id,
    })
    expect(await repository.findEntry(direct.id)).toBeNull()
  })
})
