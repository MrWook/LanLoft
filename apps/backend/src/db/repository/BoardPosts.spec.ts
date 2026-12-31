import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('BoardPostsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: BoardPostsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  let ownerId: number
  let otherId: number
  let created: number[] = []
  const now = new Date('2026-11-21T12:00:00.000Z')
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * 60 * 60 * 1000)

  // The rows of the other specs are in the same database, so only the posts of this spec are looked at
  const visibleIds = async () =>
    (await repository.findVisible(now))
      .map((row) => row.id)
      .filter((id) => created.includes(id))

  const seed = async (
    overwriteEntry?: Parameters<BoardPostsTestRepository['seedEntry']>[1],
  ) => {
    const post = await repository.seedEntry(ownerId, overwriteEntry)
    created.push(post.id)
    return post
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new BoardPostsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
    ownerId = (
      await usersRepository.seedEntry({ permissionGroupId, nickname: 'Owner' })
    ).id
    otherId = (await usersRepository.seedEntry({ permissionGroupId })).id
  })

  afterEach(async () => {
    await repository.deleteEntries(created)
    created = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should list open posts and those resolved in the last 24 hours', async () => {
    const open = await seed()
    const recent = await seed({ resolvedAt: hoursAgo(23) })
    const old = await seed({ resolvedAt: hoursAgo(25) })

    const ids = await visibleIds()

    expect(ids).toContain(open.id)
    expect(ids).toContain(recent.id)
    expect(ids).not.toContain(old.id)
  })

  it('should keep a lent post listed however old its resolvedAt is', async () => {
    const lent = await seed({
      kind: BoardPostKind.LEND,
      resolvedAt: hoursAgo(48),
      borrowerUserId: otherId,
      lentAt: hoursAgo(48),
    })

    expect(await visibleIds()).toContain(lent.id)
  })

  it('should return the author and the borrower with their names', async () => {
    const lent = await seed({
      kind: BoardPostKind.LEND,
      borrowerUserId: otherId,
      lentAt: hoursAgo(1),
    })

    const row = (await repository.findVisible(now)).find(
      (entry) => entry.id === lent.id,
    )

    expect(row).toMatchObject({
      authorId: ownerId,
      authorNickname: 'Owner',
      borrowerId: otherId,
    })
  })

  it('should list only the lent posts, the oldest loan first, with both names', async () => {
    const later = await seed({
      kind: BoardPostKind.LEND,
      borrowerUserId: otherId,
      lentAt: hoursAgo(1),
    })
    const earlier = await seed({
      kind: BoardPostKind.LEND,
      borrowerUserId: otherId,
      lentAt: hoursAgo(30),
      resolvedAt: hoursAgo(30),
    })
    const available = await seed({ kind: BoardPostKind.LEND })
    const found = await seed({ resolvedAt: hoursAgo(2) })

    const rows = (await repository.findLent()).filter((row) =>
      created.includes(row.id),
    )

    expect(rows.map((row) => row.id)).toEqual([earlier.id, later.id])
    expect(rows.map((row) => row.id)).not.toContain(available.id)
    expect(rows.map((row) => row.id)).not.toContain(found.id)
    expect(rows[0]).toMatchObject({
      ownerNickname: 'Owner',
      borrowerNickname: null,
      lentAt: hoursAgo(30),
    })
    expect(rows[0].borrowerUsername).toEqual(expect.any(String))
  })

  it('should create a post for the user', async () => {
    const id = await repository.create(ownerId, {
      kind: BoardPostKind.FOUND,
      title: 'A cable',
      body: null,
      createdAt: now,
    })
    created.push(id)

    expect(await repository.findById(id)).toMatchObject({
      userId: ownerId,
      kind: BoardPostKind.FOUND,
      title: 'A cable',
      body: null,
      resolvedAt: null,
      borrowerUserId: null,
      lentAt: null,
    })
  })

  it('should update the fields and the resolved date', async () => {
    const post = await seed()

    await repository.update(post.id, {
      kind: BoardPostKind.OFFER,
      title: 'New title',
      body: 'text',
      resolvedAt: now,
      borrowerUserId: null,
      lentAt: null,
    })

    expect(await repository.findById(post.id)).toMatchObject({
      kind: BoardPostKind.OFFER,
      title: 'New title',
      body: 'text',
      resolvedAt: now,
    })
  })

  it('should set the borrower with the date and clear both on return', async () => {
    const post = await seed({ kind: BoardPostKind.LEND })

    await repository.setBorrower(post.id, otherId, now)
    expect(await repository.findById(post.id)).toMatchObject({
      borrowerUserId: otherId,
      lentAt: now,
    })

    await repository.setBorrower(post.id, null, now)
    expect(await repository.findById(post.id)).toMatchObject({
      borrowerUserId: null,
      lentAt: null,
    })
  })

  it('should remove a post and tell whether there was one', async () => {
    const post = await seed()

    expect(await repository.remove(post.id)).toBe(true)
    expect(await repository.remove(post.id)).toBe(false)
    expect(await repository.findById(post.id)).toBeNull()
  })

  it('should make a post available again when its borrower is deleted', async () => {
    const borrower = await usersRepository.seedEntry({ permissionGroupId })
    const post = await seed({
      kind: BoardPostKind.LEND,
      borrowerUserId: borrower.id,
      lentAt: hoursAgo(1),
    })

    await usersRepository.deleteEntry(borrower.id)

    expect(await repository.findById(post.id)).toMatchObject({
      borrowerUserId: null,
    })
  })

  it('should delete the posts of a deleted user', async () => {
    const author = await usersRepository.seedEntry({ permissionGroupId })
    const post = await repository.seedEntry(author.id)

    await usersRepository.deleteEntry(author.id)

    expect(await repository.findById(post.id)).toBeNull()
  })
})
