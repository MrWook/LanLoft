import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import GameFollowsTestRepository from '~/tests/db/repositories/GameFollowsTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('GameFollowsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: GameFollowsTestRepository
  let usersRepository: UsersTestRepository
  let gamesRepository: GamesTestRepository
  let permissionGroupId: number
  const userIds: number[] = []
  const gameNames: string[] = []

  const seedUser = async (status: UserStatus = UserStatus.ACTIVE) => {
    const user = await usersRepository.seedEntry({ permissionGroupId, status })
    userIds.push(user.id)
    return user
  }

  const seedGame = async () => {
    const game = await gamesRepository.seedEntry()
    gameNames.push(game.name)
    return game
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new GameFollowsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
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
    for (const name of gameNames) {
      await gamesRepository.deleteEntry(name)
    }
    await drizzleSetup.stop()
  })

  it('follows a game once and lists it', async () => {
    const user = await seedUser()
    const game = await seedGame()

    expect(await repository.add(user.id, game.name)).toBe(true)
    expect(await repository.add(user.id, game.name)).toBe(true)

    expect(await repository.findByUser(user.id)).toEqual([game.name])
  })

  it('refuses an unknown game', async () => {
    const user = await seedUser()

    expect(await repository.add(user.id, 'no such game')).toBe(false)
    expect(await repository.findByUser(user.id)).toEqual([])
  })

  it('unfollows', async () => {
    const user = await seedUser()
    const game = await seedGame()
    await repository.add(user.id, game.name)

    await repository.remove(user.id, game.name)
    await repository.remove(user.id, game.name)

    expect(await repository.findByUser(user.id)).toEqual([])
  })

  it('finds the active followers of a game only', async () => {
    const active = await seedUser()
    const registered = await seedUser(UserStatus.REGISTERED)
    const other = await seedUser()
    const game = await seedGame()
    const otherGame = await seedGame()
    await repository.add(active.id, game.name)
    await repository.add(registered.id, game.name)
    await repository.add(other.id, otherGame.name)

    expect(await repository.findFollowers(game.name)).toEqual([active.id])
  })

  it('follows a renamed game', async () => {
    const user = await seedUser()
    const game = await seedGame()
    await repository.add(user.id, game.name)
    const renamed = `${game.name}-renamed`
    gameNames.push(renamed)

    await gamesRepository.update(game.name, { name: renamed })

    expect(await repository.findByUser(user.id)).toEqual([renamed])
  })

  it('drops the follows of a removed game', async () => {
    const user = await seedUser()
    const game = await seedGame()
    await repository.add(user.id, game.name)

    await gamesRepository.deleteEntry(game.name)

    expect(await repository.findByUser(user.id)).toEqual([])
  })
})
