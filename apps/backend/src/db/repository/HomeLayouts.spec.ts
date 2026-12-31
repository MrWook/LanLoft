import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import HomeLayoutsTestRepository from '~/tests/db/repositories/HomeLayoutsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import usersTable from '~/src/db/schema/users'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'

describe('HomeLayoutsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: HomeLayoutsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  const seedUser = async () =>
    await usersRepository.seedEntry({ permissionGroupId })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new HomeLayoutsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should follow the default for a user without a row', async () => {
    const user = await seedUser()

    expect(await repository.find(user.id)).toEqual({
      order: null,
      hiddenSections: [],
    })
  })

  it('should return what was saved', async () => {
    const user = await seedUser()
    const layout = {
      order: [...HOME_SECTIONS].reverse(),
      hiddenSections: ['faq' as const, 'rules' as const],
    }

    expect(await repository.save(user.id, layout)).toEqual(layout)
    expect(await repository.find(user.id)).toEqual(layout)
  })

  it('should replace an earlier layout', async () => {
    const user = await seedUser()
    await repository.save(user.id, {
      order: [...HOME_SECTIONS].reverse(),
      hiddenSections: ['faq'],
    })

    await repository.save(user.id, { order: null, hiddenSections: ['rules'] })

    expect(await repository.find(user.id)).toEqual({
      order: null,
      hiddenSections: ['rules'],
    })
    expect(await repository.findRows(user.id)).toHaveLength(1)
  })

  it('should delete the row for a layout that follows the default', async () => {
    const user = await seedUser()
    await repository.save(user.id, { order: null, hiddenSections: ['faq'] })

    const saved = await repository.save(user.id, {
      order: null,
      hiddenSections: [],
    })

    expect(saved).toEqual({ order: null, hiddenSections: [] })
    expect(await repository.findRows(user.id)).toEqual([])
  })

  it('should drop a hidden section that no longer exists', async () => {
    const user = await seedUser()
    await repository.insertRow({
      userId: user.id,
      sectionOrder: null,
      hiddenSections: 'faq,oldThing',
    })

    expect(await repository.find(user.id)).toEqual({
      order: null,
      hiddenSections: ['faq'],
    })
  })

  it('should add a section that the stored order lacks', async () => {
    const user = await seedUser()
    const [removed, ...rest] = HOME_SECTIONS
    await repository.insertRow({
      userId: user.id,
      sectionOrder: [...rest, 'oldThing'].join(','),
      hiddenSections: '',
    })

    const { order } = await repository.find(user.id)

    expect(order).toEqual([...HOME_SECTIONS])
    expect(order).toContain(removed)
  })

  it('should delete the row with the user', async () => {
    const user = await seedUser()
    await repository.save(user.id, { order: null, hiddenSections: ['faq'] })

    await drizzleSetup.db
      .delete(usersTable)
      .where(eq(usersTable.id, user.id))
      .execute()

    expect(await repository.findRows(user.id)).toEqual([])
  })
})
