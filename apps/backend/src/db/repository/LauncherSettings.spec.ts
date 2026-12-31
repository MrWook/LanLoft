import LauncherSettingsChangedError from '../../services/launcherSettings/LauncherSettingsChangedError'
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

    await repository.replaceAll(
      [
        { key: 'c', value: '30' },
        { key: 'a', value: '1' },
      ],
      [
        { key: 'a', value: '1' },
        { key: 'b', value: '2' },
        { key: 'c', value: '3' },
      ],
    )

    expect(await repository.findAll()).toEqual([
      { key: 'c', value: '30' },
      { key: 'a', value: '1' },
    ])
  })

  it('empties the table for an empty list', async () => {
    await repository.seedEntry('a', '1', 0)

    await repository.replaceAll([], [{ key: 'a', value: '1' }])

    expect(await repository.findAll()).toEqual([])
  })

  it.each([
    ['a changed value', [{ key: 'a', value: 'old' }]],
    [
      'another order',
      [
        { key: 'b', value: '2' },
        { key: 'a', value: '1' },
      ],
    ],
    ['a key added meanwhile', []],
    [
      'a key removed meanwhile',
      [
        { key: 'a', value: '1' },
        { key: 'b', value: '2' },
      ],
    ],
  ])('refuses a save of a list loaded with %s', async (_name, loaded) => {
    await repository.seedEntry('a', '1', 0)

    await expect(
      repository.replaceAll([{ key: 'z', value: '9' }], loaded),
    ).rejects.toBeInstanceOf(LauncherSettingsChangedError)

    expect(await repository.findAll()).toEqual([{ key: 'a', value: '1' }])
  })

  it('lets two saves of the same loaded list at once through only once', async () => {
    await repository.seedEntry('a', '1', 0)
    const loaded = [{ key: 'a', value: '1' }]

    const results = await Promise.allSettled([
      repository.replaceAll([{ key: 'a', value: 'first' }], loaded),
      repository.replaceAll([{ key: 'a', value: 'second' }], loaded),
    ])

    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(await repository.findAll()).toHaveLength(1)
  })
})
