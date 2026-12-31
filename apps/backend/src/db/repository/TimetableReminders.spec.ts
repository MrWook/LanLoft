import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import TimetableRemindersTestRepository from '~/tests/db/repositories/TimetableRemindersTest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

// The columns are datetimes without fractions, so a time to compare with has whole seconds
const now = new Date(Math.floor(Date.now() / 1000) * 1000)
const minutesFromNow = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000)

describe('TimetableRemindersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TimetableRemindersTestRepository
  let timetableRepository: TimetableTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number

  // The specs share one database and run in parallel, so every test works with what it created and removes it again,
  // which takes the reminders along by cascade.
  let createdEntryIds: number[] = []
  let createdUserIds: number[] = []

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    createdUserIds.push(user.id)
    return user
  }

  const seedEntry = async (start: Date) => {
    const entry = await timetableRepository.seedEntry({
      start,
      end: new Date(start.getTime() + 3_600_000),
    })
    createdEntryIds.push(entry.id)
    return entry
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TimetableRemindersTestRepository(drizzleSetup.db)
    timetableRepository = new TimetableTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
  })

  afterEach(async () => {
    for (const id of createdEntryIds) {
      await timetableRepository.deleteEntry(id)
    }
    for (const id of createdUserIds) {
      await usersRepository.deleteEntry(id)
    }
    createdEntryIds = []
    createdUserIds = []
  })

  afterAll(async () => {
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  const dueOf = async (timetableId: number, lead = 10) =>
    (await repository.findDue(now, lead)).find(
      (due) => due.timetableId === timetableId,
    )

  it('should set and remove a reminder', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(60))

    await repository.set(entry.id, user.id, true)
    await repository.set(entry.id, user.id, true)
    expect(await repository.findForUser(user.id)).toEqual([entry.id])

    await repository.set(entry.id, user.id, false)
    expect(await repository.findForUser(user.id)).toEqual([])
    expect(await repository.findByTimetableId(entry.id)).toEqual([])
  })

  it('should answer false for an entry that is gone', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(60))
    await timetableRepository.deleteEntry(entry.id)

    expect(await repository.set(entry.id, user.id, true)).toBe(false)
  })

  it('should find due reminders', async () => {
    const first = await seedUser()
    const second = await seedUser()
    const entry = await seedEntry(minutesFromNow(5))
    await repository.set(entry.id, first.id, true)
    await repository.set(entry.id, second.id, true)

    const due = await dueOf(entry.id)

    expect(due?.title).toBe(entry.title)
    expect(due?.start).toEqual(entry.start)
    expect(due?.userIds.sort()).toEqual([first.id, second.id].sort())
  })

  it('should not find an entry that starts after the lead time', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(11))
    await repository.set(entry.id, user.id, true)

    expect(await dueOf(entry.id)).toBeUndefined()
    expect(await dueOf(entry.id, 15)).toBeDefined()
  })

  it('should not resend a sent reminder', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(5))
    await repository.set(entry.id, user.id, true)

    await repository.markSent(entry.id, entry.start, [user.id])

    expect(await dueOf(entry.id)).toBeUndefined()
    // setting the reminder again must keep its sentFor, so it doesn't fire a second time
    await repository.set(entry.id, user.id, true)
    expect(await dueOf(entry.id)).toBeUndefined()
  })

  it('should still find a reminder that was set after the others were marked', async () => {
    const first = await seedUser()
    const second = await seedUser()
    const entry = await seedEntry(minutesFromNow(5))
    await repository.set(entry.id, first.id, true)

    await repository.markSent(entry.id, entry.start, [first.id])
    await repository.set(entry.id, second.id, true)

    expect((await dueOf(entry.id))?.userIds).toEqual([second.id])
  })

  it('should fire again after the start moved', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(5))
    await repository.set(entry.id, user.id, true)
    await repository.markSent(entry.id, minutesFromNow(-50), [user.id])

    expect(await dueOf(entry.id)).toBeDefined()
  })

  it('should skip started entries', async () => {
    const user = await seedUser()
    const entry = await seedEntry(minutesFromNow(-1))
    await repository.set(entry.id, user.id, true)

    expect(await dueOf(entry.id)).toBeUndefined()
  })
})
