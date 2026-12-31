import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import permissionGroupsTable from '../schema/permissionGroups'
import dutyAvailabilitiesTable from '../schema/dutyAvailabilities'
import dutyPreferencesTable from '../schema/dutyPreferences'
import DutyAvailabilityRepository from './DutyAvailability'

describe('DutyAvailabilityRepository', () => {
  // A database of its own: the seeded attendee group holds dutyList in the shared one, so no group would be left out
  let drizzleSetup: IsolatedDatabase
  let repository: DutyAvailabilityRepository
  let users: UsersTestRepository
  let helperGroupId: number
  let otherGroupId: number
  let seededUserIds: number[] = []
  const at = (time: string) => `2031-06-15T${time}:00.000Z`
  const range = (start: string, end: string, note: string | null = null) => ({
    start: at(start),
    end: at(end),
    note,
  })

  const seedUser = async (
    overwrite: Parameters<UsersTestRepository['seedEntry']>[0] = {},
  ) => {
    const user = await users.seedEntry({
      permissionGroupId: helperGroupId,
      ...overwrite,
    })
    seededUserIds.push(user.id)
    return user
  }

  // The specs share the tables, so only the entries of the own users count
  const ownEntries = async () =>
    (await repository.findAll()).filter((entry) =>
      seededUserIds.includes(entry.userId),
    )

  beforeAll(async () => {
    drizzleSetup = await createIsolatedDatabase()
    repository = new DutyAvailabilityRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    const groups = new PermissionGroupsTestRepository(drizzleSetup.db)
    helperGroupId = (await groups.seedEntry()).id
    otherGroupId = (await groups.seedEntry()).id
    await new PermissionsTestRepository(drizzleSetup.db).seedEntry({
      permissionGroupId: helperGroupId,
      routeName: 'dutyList',
    })
  }, ISOLATED_DATABASE_TIMEOUT)

  afterEach(async () => {
    await drizzleSetup.db
      .delete(dutyAvailabilitiesTable)
      .where(inArray(dutyAvailabilitiesTable.userId, seededUserIds))
      .execute()
    await drizzleSetup.db
      .delete(dutyPreferencesTable)
      .where(inArray(dutyPreferencesTable.userId, seededUserIds))
      .execute()
    seededUserIds = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should return nothing for a user who saved nothing', async () => {
    const user = await seedUser()

    expect(await repository.findOwn(user.id)).toEqual({
      ranges: [],
      preferences: '',
    })
  })

  it('should save the ranges sorted by start and the text, and replace them as a whole', async () => {
    const user = await seedUser()
    await repository.replace(
      user.id,
      [range('14:00', '16:00', 'Bar'), range('08:00', '10:00')],
      'Bar or door',
    )

    expect(await repository.findOwn(user.id)).toEqual({
      ranges: [range('08:00', '10:00'), range('14:00', '16:00', 'Bar')],
      preferences: 'Bar or door',
    })

    await repository.replace(user.id, [range('18:00', '20:00')], '')

    expect(await repository.findOwn(user.id)).toEqual({
      ranges: [range('18:00', '20:00')],
      preferences: '',
    })
  })

  it('should clear the ranges and the text with an empty save', async () => {
    const user = await seedUser()
    await repository.replace(user.id, [range('08:00', '10:00')], 'Bar')

    await repository.replace(user.id, [], '')

    expect(await repository.findOwn(user.id)).toEqual({
      ranges: [],
      preferences: '',
    })
  })

  it('should keep the ranges of another user', async () => {
    const first = await seedUser()
    const second = await seedUser()
    await repository.replace(first.id, [range('08:00', '10:00')], '')
    await repository.replace(second.id, [range('12:00', '14:00')], '')

    await repository.replace(first.id, [], '')

    expect((await repository.findOwn(second.id)).ranges).toHaveLength(1)
  })

  it('should list the helpers with a range or a text, sorted by name', async () => {
    const bea = await seedUser({ nickname: 'Bea' })
    const ann = await seedUser({ nickname: 'Ann' })
    const textOnly = await seedUser({ nickname: 'Cid' })
    const nothing = await seedUser({ nickname: 'Dan' })
    await repository.replace(bea.id, [range('08:00', '10:00', 'Bar')], '')
    await repository.replace(ann.id, [range('06:00', '07:00')], 'Door')
    await repository.replace(textOnly.id, [], 'Anything')
    await repository.replace(nothing.id, [], '')

    const entries = await ownEntries()

    expect(entries).toEqual([
      {
        userId: ann.id,
        displayName: 'Ann',
        ranges: [range('06:00', '07:00')],
        preferences: 'Door',
      },
      {
        userId: bea.id,
        displayName: 'Bea',
        ranges: [range('08:00', '10:00', 'Bar')],
        preferences: '',
      },
      {
        userId: textOnly.id,
        displayName: 'Cid',
        ranges: [],
        preferences: 'Anything',
      },
    ])
  })

  it('should list a helper who holds dutyList through the attendee group and a super user', async () => {
    const attendeeGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry({ name: ATTENDEE_PERMISSION_GROUP_NAME })
    const permissions = new PermissionsTestRepository(drizzleSetup.db)
    await permissions.seedEntry({
      permissionGroupId: attendeeGroup.id,
      routeName: 'dutyList',
    })
    try {
      const staff = await seedUser({
        nickname: 'Staff',
        permissionGroupId: otherGroupId,
      })
      const root = await seedUser({
        nickname: 'Root',
        permissionGroupId: otherGroupId,
        isSuper: true,
      })
      await repository.replace(staff.id, [range('08:00', '10:00')], '')
      await repository.replace(root.id, [], 'Anything')

      const entries = await ownEntries()

      expect(entries.map((entry) => entry.userId)).toEqual([root.id, staff.id])
    } finally {
      await permissions.deleteEntry(attendeeGroup.id, 'dutyList')
      await drizzleSetup.db
        .delete(permissionGroupsTable)
        .where(eq(permissionGroupsTable.id, attendeeGroup.id))
        .execute()
    }
  })

  it('should list only active users of groups that hold dutyList', async () => {
    const helper = await seedUser({ nickname: 'Helper' })
    const outsider = await seedUser({
      nickname: 'Outsider',
      permissionGroupId: otherGroupId,
    })
    const blocked = await seedUser({
      nickname: 'Blocked',
      status: UserStatus.BLOCKED,
    })
    for (const user of [helper, outsider, blocked]) {
      await repository.replace(user.id, [range('08:00', '10:00')], '')
    }

    const entries = await ownEntries()

    expect(entries.map((entry) => entry.userId)).toEqual([helper.id])
  })
})
