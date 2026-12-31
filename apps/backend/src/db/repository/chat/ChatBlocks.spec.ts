import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import ChatBlocksTestRepository from '~/tests/db/repositories/ChatBlocksTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('ChatBlocksRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ChatBlocksTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  const userIds: number[] = []

  const seedUser = async (nickname: string | null) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      nickname,
    })
    userIds.push(user.id)
    return user
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ChatBlocksTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterEach(async () => {
    await repository.deleteOfUsers(userIds)
  })

  afterAll(async () => {
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('should block idempotently and list the blocked users by nickname', async () => {
    const blocker = await seedUser('Blocker')
    const zed = await seedUser('Zed')
    const anna = await seedUser('Anna')

    await repository.block(blocker.id, zed.id)
    await repository.block(blocker.id, anna.id)
    await repository.block(blocker.id, anna.id)

    expect(await repository.findBlocked(blocker.id)).toEqual([
      { id: anna.id, nickname: 'Anna' },
      { id: zed.id, nickname: 'Zed' },
    ])
  })

  it('should show the username of a user without a nickname', async () => {
    const blocker = await seedUser('Blocker')
    const blocked = await seedUser(null)

    await repository.block(blocker.id, blocked.id)

    expect(await repository.findBlocked(blocker.id)).toEqual([
      { id: blocked.id, nickname: blocked.username },
    ])
  })

  it('should unblock and tell whether a block existed', async () => {
    const blocker = await seedUser('Blocker')
    const blocked = await seedUser('Blocked')
    await repository.block(blocker.id, blocked.id)

    expect(await repository.unblock(blocker.id, blocked.id)).toBe(true)
    expect(await repository.unblock(blocker.id, blocked.id)).toBe(false)
    expect(await repository.findBlocked(blocker.id)).toEqual([])
  })

  it('should find a block in either direction', async () => {
    const blocker = await seedUser('Blocker')
    const blocked = await seedUser('Blocked')
    const other = await seedUser('Other')
    await repository.block(blocker.id, blocked.id)

    expect(await repository.isBlockedEitherWay(blocker.id, blocked.id)).toBe(
      true,
    )
    expect(await repository.isBlockedEitherWay(blocked.id, blocker.id)).toBe(
      true,
    )
    expect(await repository.isBlockedEitherWay(blocker.id, other.id)).toBe(
      false,
    )
  })

  it('should find who of the given users blocked an author', async () => {
    const author = await seedUser('Author')
    const first = await seedUser('First')
    const second = await seedUser('Second')
    const third = await seedUser('Third')
    await repository.block(first.id, author.id)
    await repository.block(third.id, author.id)
    await repository.block(author.id, second.id)

    expect(
      await repository.findBlockersOf(author.id, [first.id, second.id]),
    ).toEqual([first.id])
    expect(await repository.findBlockersOf(author.id, [])).toEqual([])
  })
})
