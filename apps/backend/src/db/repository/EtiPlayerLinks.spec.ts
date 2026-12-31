import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { EtiPlayerSource } from '~/src/db/schema/independent/etiPlayers'

describe('EtiPlayerLinksRepository', () => {
  let drizzleSetup: DrizzleSetup
  let links: EtiPlayerLinksTestRepository
  let players: EtiPlayersTestRepository
  let users: UsersTestRepository
  let permissionGroupId: number

  // Every test removes what it created; the links go with their user
  let userIds: number[] = []
  let playerIds: number[] = []

  const seedUser = async () => {
    const user = await users.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user
  }

  const seedPlayer = async (
    overwrite?: Parameters<EtiPlayersTestRepository['seedEntry']>[0],
  ) => {
    const player = await players.seedEntry(overwrite)
    playerIds.push(player.id)
    return player
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    links = new EtiPlayerLinksTestRepository(drizzleSetup.db)
    players = new EtiPlayersTestRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  afterEach(async () => {
    for (const id of playerIds) {
      await players.deleteEntry(id)
    }
    for (const id of userIds) {
      await users.deleteEntry(id)
    }
    userIds = []
    playerIds = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should claim an unlinked player', async () => {
    const user = await seedUser()
    const player = await seedPlayer()

    const isClaimed = await links.claim(player.id, user.id)

    expect(isClaimed).toBe(true)
    expect(await links.findByPlayerId(player.id)).toEqual({ userId: user.id })
  })

  it('should refuse to claim a player linked to someone else', async () => {
    const owner = await seedUser()
    const other = await seedUser()
    const player = await seedPlayer()
    await links.claim(player.id, owner.id)

    const isClaimed = await links.claim(player.id, other.id)

    expect(isClaimed).toBe(false)
    expect(await links.findByPlayerId(player.id)).toEqual({ userId: owner.id })
  })

  it("should unclaim only the caller's own link", async () => {
    const owner = await seedUser()
    const other = await seedUser()
    const player = await seedPlayer()
    await links.claim(player.id, owner.id)

    const isUnclaimedByOther = await links.unclaim(player.id, other.id)
    expect(isUnclaimedByOther).toBe(false)
    expect(await links.findByPlayerId(player.id)).toEqual({ userId: owner.id })

    const isUnclaimedByOwner = await links.unclaim(player.id, owner.id)
    expect(isUnclaimedByOwner).toBe(true)
    expect(await links.findByPlayerId(player.id)).toBeUndefined()
  })

  it('should set and clear a link', async () => {
    const first = await seedUser()
    const second = await seedUser()
    const player = await seedPlayer()

    expect(await links.set(player.id, first.id)).toBe(true)
    expect(await links.findByPlayerId(player.id)).toEqual({ userId: first.id })

    expect(await links.set(player.id, second.id)).toBe(true)
    expect(await links.findByPlayerId(player.id)).toEqual({
      userId: second.id,
    })

    expect(await links.set(player.id, null)).toBe(true)
    expect(await links.findByPlayerId(player.id)).toBeUndefined()
    // clearing a player without a link is no error, the player exists
    expect(await links.set(player.id, null)).toBe(true)

    expect(await links.set(2147483000, first.id)).toBe(false)
    expect(await links.set(2147483000, null)).toBe(false)
  })

  it('should keep the link when the player row is wiped and recreated with the same source and key', async () => {
    const user = await seedUser()
    const key = { source: EtiPlayerSource.LAN_SERVER, sourceKey: '42' }
    const before = await seedPlayer(key)
    await links.claim(before.id, user.id)

    await players.deleteEntry(before.id)
    const after = await seedPlayer(key)

    expect(after.id).not.toBe(before.id)
    expect(await links.findByPlayerId(after.id)).toEqual({ userId: user.id })
  })
})
