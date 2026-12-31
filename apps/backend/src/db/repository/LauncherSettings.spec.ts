import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import LauncherSettingsTestRepository from '~/tests/db/repositories/LauncherSettingsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('LauncherSettingsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: LauncherSettingsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new LauncherSettingsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('finds the settings ordered by position', async () => {
    await repository.seedEntry('b', '2', 1)
    await repository.seedEntry('c', '3', 2)
    await repository.seedEntry('a', '1', 0)

    expect(await repository.findAll()).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: '2' },
      { key: 'c', value: '3' },
    ])
  })

  it('replaces the whole list, deleting missing keys and renumbering', async () => {
    await repository.seedEntry('a', '1', 0)
    await repository.seedEntry('b', '2', 1)
    await repository.seedEntry('c', '3', 2)

    await repository.replaceAll([
      { key: 'c', value: '30' },
      { key: 'a', value: '1' },
    ])

    expect(await repository.findAll()).toEqual([
      { key: 'c', value: '30' },
      { key: 'a', value: '1' },
    ])
  })

  it('empties the table for an empty list', async () => {
    await repository.seedEntry('a', '1', 0)

    await repository.replaceAll([])

    expect(await repository.findAll()).toEqual([])
  })
})
