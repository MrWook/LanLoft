import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { EtiPlayerSource } from '~/src/db/schema/independent/etiPlayers'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { and, eq } from 'drizzle-orm'
import etiPlayerLinksTable from '~/src/db/schema/independent/etiPlayerLinks'

describe('EtiPlayerLinksRepository', () => {
  let drizzleSetup: DrizzleSetup
  let links: EtiPlayerLinksTestRepository
  let players: EtiPlayersTestRepository
  let users: UsersTestRepository
  let permissionGroupId: number

  // Every test removes what it created; the links go with their user
  let userIds: number[] = []
  let playerIds: number[] = []

  const seedUser = async (status = UserStatus.ACTIVE) => {
    const user = await users.seedEntry({ permissionGroupId, status })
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

  // A user who is not active shows nowhere, so the chip offers the claim and the claim has to win.
  it.each([UserStatus.BLOCKED, UserStatus.DELETED, UserStatus.REGISTERED])(
    'should take over a link held by a %s user',
    async (status) => {
      const holder = await seedUser(status)
      const claimer = await seedUser()
      const player = await seedPlayer()
      await links.claim(player.id, holder.id)

      const isClaimed = await links.claim(player.id, claimer.id)

      expect(isClaimed).toBe(true)
      expect(await links.findByPlayerId(player.id)).toEqual({
        userId: claimer.id,
      })
    },
  )

  // The link vanishes while the claim waits for its lock, so the claim finds the player free and links it.
  it('should claim a player whose link another transaction deletes while the claim waits', async () => {
    const holder = await seedUser()
    const claimer = await seedUser()
    const player = await seedPlayer()
    await links.claim(player.id, holder.id)
    const isLinkOfPlayer = and(
      eq(etiPlayerLinksTable.source, player.source),
      eq(etiPlayerLinksTable.sourceKey, player.sourceKey),
    )
    const other = await getDrizzleClient()
    try {
      let claim: Promise<boolean> | undefined
      await other.db.transaction(async (tx) => {
        await tx
          .select()
          .from(etiPlayerLinksTable)
          .where(isLinkOfPlayer)
          .for('update')
        claim = links.claim(player.id, claimer.id)
        // gives the claim the time to reach the locked link
        await new Promise((resolve) => setTimeout(resolve, 200))
        await tx.delete(etiPlayerLinksTable).where(isLinkOfPlayer)
      })

      expect(await claim).toBe(true)
      expect(await links.findByPlayerId(player.id)).toEqual({
        userId: claimer.id,
      })
    } finally {
      await other.stop()
    }
  })

  it('should let exactly one of two claims of a free player at once win', async () => {
    const first = await seedUser()
    const second = await seedUser()
    const player = await seedPlayer()
    const other = await getDrizzleClient()
    try {
      const otherLinks = new EtiPlayerLinksTestRepository(other.db)

      const results = await Promise.all([
        links.claim(player.id, first.id),
        otherLinks.claim(player.id, second.id),
      ])

      expect(results.filter(Boolean)).toHaveLength(1)
      const winner = results[0] ? first.id : second.id
      expect(await links.findByPlayerId(player.id)).toEqual({ userId: winner })
    } finally {
      await other.stop()
    }
  })

  it('should report false for a second claim of the own link', async () => {
    const owner = await seedUser()
    const player = await seedPlayer()
    await links.claim(player.id, owner.id)

    expect(await links.claim(player.id, owner.id)).toBe(false)
    expect(await links.findByPlayerId(player.id)).toEqual({ userId: owner.id })
  })

  it('should report false for the claim of an unknown player', async () => {
    const user = await seedUser()

    expect(await links.claim(2147483000, user.id)).toBe(false)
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

  it('should report false for the link to a user deleted after the route checked them', async () => {
    const user = await users.seedEntry({ permissionGroupId })
    const player = await seedPlayer()
    await users.deleteEntry(user.id)

    expect(await links.set(player.id, user.id)).toBe(false)
    expect(await links.findByPlayerId(player.id)).toBeUndefined()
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
