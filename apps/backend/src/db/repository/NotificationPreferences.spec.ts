import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import NotificationPreferencesTestRepository from '~/tests/db/repositories/NotificationPreferencesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'

describe('NotificationPreferencesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: NotificationPreferencesTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  const seedUser = async () =>
    await usersRepository.seedEntry({ permissionGroupId })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new NotificationPreferencesTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should return what was saved', async () => {
    const user = await seedUser()
    const preferences = {
      mutedAreas: [NotificationArea.ORDERS, NotificationArea.BOARD],
      quietHoursMode: QuietHoursMode.CUSTOM,
      quietHoursStart: '22:30',
      quietHoursEnd: '07:00',
    }

    expect(await repository.save(user.id, preferences)).toBe(true)

    const found = (await repository.findByUserIds([user.id])).get(user.id)
    expect(found).toEqual({
      ...preferences,
      doNotDisturbUntil: null,
      mutedAreas: expect.arrayContaining(preferences.mutedAreas) as unknown,
    })
    expect(found?.mutedAreas).toHaveLength(2)
  })

  it('should return the defaults for a user never saved', async () => {
    const user = await seedUser()

    const found = await repository.findByUserIds([user.id])

    expect(found.get(user.id)).toEqual({
      mutedAreas: [],
      quietHoursMode: QuietHoursMode.DEFAULT,
      quietHoursStart: null,
      quietHoursEnd: null,
      doNotDisturbUntil: null,
    })
  })

  it('should answer for several users at once and skip unknown ones', async () => {
    const muted = await seedUser()
    const plain = await seedUser()
    await repository.save(muted.id, {
      mutedAreas: [NotificationArea.FOOD_RUNS],
      quietHoursMode: QuietHoursMode.OFF,
      quietHoursStart: null,
      quietHoursEnd: null,
    })

    const found = await repository.findByUserIds([muted.id, plain.id, 0])

    expect(found.get(muted.id)?.mutedAreas).toEqual([
      NotificationArea.FOOD_RUNS,
    ])
    expect(found.get(muted.id)?.quietHoursMode).toBe(QuietHoursMode.OFF)
    expect(found.get(plain.id)?.mutedAreas).toEqual([])
    expect(found.get(plain.id)?.doNotDisturbUntil).toBeNull()
    expect(found.has(0)).toBe(false)
    expect((await repository.findByUserIds([])).size).toBe(0)
  })

  it('should replace the areas when saving again', async () => {
    const user = await seedUser()
    const base = {
      quietHoursMode: QuietHoursMode.DEFAULT,
      quietHoursStart: null,
      quietHoursEnd: null,
    }
    await repository.save(user.id, {
      ...base,
      mutedAreas: [NotificationArea.ORDERS, NotificationArea.SEATING],
    })

    await repository.save(user.id, {
      ...base,
      mutedAreas: [NotificationArea.TIMETABLE],
    })

    expect(
      (await repository.findByUserIds([user.id])).get(user.id)?.mutedAreas,
    ).toEqual([NotificationArea.TIMETABLE])
  })

  it('should answer false for an unknown user', async () => {
    expect(
      await repository.save(0, {
        mutedAreas: [NotificationArea.ORDERS],
        quietHoursMode: QuietHoursMode.DEFAULT,
        quietHoursStart: null,
        quietHoursEnd: null,
      }),
    ).toBe(false)
  })

  it('should delete the mutes with the user', async () => {
    const user = await seedUser()
    await repository.save(user.id, {
      mutedAreas: [NotificationArea.ORDERS],
      quietHoursMode: QuietHoursMode.DEFAULT,
      quietHoursStart: null,
      quietHoursEnd: null,
    })

    await usersRepository.deleteEntry(user.id)

    expect(await repository.findMutedAreaRows(user.id)).toEqual([])
  })
})
