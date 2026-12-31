import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PermissionGroupsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PermissionGroupsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PermissionGroupsTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all permission groups', async () => {
    const g1 = await repository.seedEntry()
    const g2 = await repository.seedEntry()

    const groups = await repository.findAll()
    const foundEntries = groups.filter((entry) => {
      return entry.name === g1.name || entry.name === g2.name
    })
    expect(foundEntries).toHaveLength(2)
  })
})
