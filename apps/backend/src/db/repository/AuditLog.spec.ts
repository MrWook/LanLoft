import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import AuditLogTestRepository from '~/tests/db/repositories/AuditLogTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import { AUDIT_ATTENDEE_GROUP_NAME } from '~/src/db/repository/AuditLog'
import permissionGroupsTable from '../schema/permissionGroups'
import { eq } from 'drizzle-orm'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('AuditLogRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: AuditLogTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionsRepository: PermissionsTestRepository
  let attendeeGroupId: number

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new AuditLogTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionsRepository = new PermissionsTestRepository(drizzleSetup.db)
    // the test database is not seeded, so the attendee group and its permission are made here,
    // unless Permissions.spec.ts, which shares the database, left the group behind
    const existing = await drizzleSetup.db
      .select()
      .from(permissionGroupsTable)
      .where(eq(permissionGroupsTable.name, AUDIT_ATTENDEE_GROUP_NAME))
    const group =
      existing.at(0) ??
      (await permissionGroupsRepository.seedEntry({
        name: AUDIT_ATTENDEE_GROUP_NAME,
      }))
    attendeeGroupId = group.id
    await permissionsRepository.seedEntry({
      permissionGroupId: attendeeGroupId,
      routeName: 'pollVote',
    })
  })

  afterAll(async () => {
    // the group stays, as a spec running in parallel may hold it
    await permissionsRepository.deleteEntry(attendeeGroupId, 'pollVote')
    await drizzleSetup.stop()
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  const entry = {
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    username: 'audit-user',
    method: 'PUT',
    url: '/api/some/:id',
    targetId: null,
    change: null,
    userId: null,
  }

  it('finds the newest first', async () => {
    const first = await repository.seedEntry()
    const second = await repository.seedEntry()

    const { entries, hasMore } = await repository.find({}, 10)

    expect(entries.map((row) => row.id)).toEqual([second.id, first.id])
    expect(hasMore).toBe(false)
  })

  it('filters by username, routeName, targetId and scope, combined', async () => {
    const match = await repository.seedEntry({
      username: 'anna',
      routeName: 'boardEdit',
      targetId: 5,
      scope: 'attendee',
    })
    await repository.seedEntry({ username: 'bob', routeName: 'boardEdit' })
    await repository.seedEntry({ username: 'anna', routeName: 'pollVote' })
    await repository.seedEntry({
      username: 'anna',
      routeName: 'boardEdit',
      targetId: 6,
    })
    await repository.seedEntry({
      username: 'anna',
      routeName: 'boardEdit',
      targetId: 5,
      scope: 'staff',
    })

    const { entries } = await repository.find(
      {
        username: 'anna',
        routeName: 'boardEdit',
        targetId: 5,
        scope: 'attendee',
      },
      10,
    )
    expect(entries.map((row) => row.id)).toEqual([match.id])

    const both = await repository.find({ username: 'anna', targetId: 5 }, 10)
    expect(both.entries).toHaveLength(2)
  })

  it('pages with beforeId and tells hasMore', async () => {
    const oldest = await repository.seedEntry()
    const middle = await repository.seedEntry()
    const newest = await repository.seedEntry()

    const first = await repository.find({}, 2)
    expect(first.entries.map((row) => row.id)).toEqual([newest.id, middle.id])
    expect(first.hasMore).toBe(true)

    const second = await repository.find({ beforeId: first.entries[1].id }, 2)
    expect(second.entries.map((row) => row.id)).toEqual([oldest.id])
    expect(second.hasMore).toBe(false)
  })

  it('finds the entries up to a moment with until, combined with beforeId', async () => {
    const oldest = await repository.seedEntry({
      createdAt: new Date('2026-06-01T20:00:00Z'),
    })
    const atTheMoment = await repository.seedEntry({
      createdAt: new Date('2026-06-01T22:00:00Z'),
    })
    await repository.seedEntry({ createdAt: new Date('2026-06-01T23:00:00Z') })

    const first = await repository.find(
      { until: '2026-06-01T22:00:00.000Z' },
      1,
    )
    expect(first.entries.map((row) => row.id)).toEqual([atTheMoment.id])
    expect(first.hasMore).toBe(true)

    const second = await repository.find(
      { until: '2026-06-01T22:00:00.000Z', beforeId: atTheMoment.id },
      1,
    )
    expect(second.entries.map((row) => row.id)).toEqual([oldest.id])
    expect(second.hasMore).toBe(false)
  })

  it('keeps the rows of a deleted user by username', async () => {
    const user = await usersRepository.seedEntry({
      permissionGroupId: attendeeGroupId,
    })
    const seeded = await repository.seedEntry({
      userId: user.id,
      username: user.username,
    })

    await usersRepository.deleteEntry(user.id)

    const { entries } = await repository.find({ username: user.username }, 10)
    expect(entries.map((row) => row.id)).toEqual([seeded.id])
    expect(entries[0].userId).toBeNull()
  })

  it('marks a route the user group holds as attendee', async () => {
    await repository.create({ ...entry, routeName: 'pollVote' })

    const { entries } = await repository.find({}, 10)
    expect(entries[0].scope).toBe('attendee')
  })

  it('marks any other route as staff', async () => {
    await repository.create({ ...entry, routeName: 'ordersBalanceEdit' })

    const { entries } = await repository.find({}, 10)
    expect(entries[0].scope).toBe('staff')
  })

  it('finds the scope of a route', async () => {
    expect(await repository.findScope('pollVote')).toBe('attendee')
    expect(await repository.findScope('ordersBalanceEdit')).toBe('staff')
  })

  it('takes an explicit scope over the derived one', async () => {
    await repository.create({
      ...entry,
      routeName: 'boardEdit',
      scope: 'staff',
    })

    const { entries } = await repository.find({}, 10)
    expect(entries[0].scope).toBe('staff')
  })

  it('lists the distinct usernames and route names', async () => {
    await repository.seedEntry({ username: 'bob', routeName: 'b' })
    await repository.seedEntry({ username: 'anna', routeName: 'a' })
    await repository.seedEntry({ username: 'bob', routeName: 'a' })

    expect(await repository.findFilterOptions()).toEqual({
      usernames: ['anna', 'bob'],
      routeNames: ['a', 'b'],
    })
  })

  it('deletes only the rows older than the cutoff', async () => {
    await repository.seedEntry({ createdAt: new Date('2025-01-01T00:00:00Z') })
    const young = await repository.seedEntry({
      createdAt: new Date('2026-06-01T00:00:00Z'),
    })

    const deleted = await repository.deleteOlderThan(
      new Date('2026-01-01T00:00:00Z'),
    )

    expect(deleted).toBe(1)
    const { entries } = await repository.find({}, 10)
    expect(entries.map((row) => row.id)).toEqual([young.id])
  })
})
