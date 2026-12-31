import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import SettingsTestRepository from '~/tests/db/repositories/SettingsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('SettingsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: SettingsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new SettingsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all settings', async () => {
    await repository.seedEntry()
    await repository.seedEntry()

    const settings = await repository.findAll()

    expect(settings).toHaveLength(2)
  })

  it('should find the value of a setting, and null for an unknown one', async () => {
    const seeded = await repository.seedEntry()

    expect(await repository.findValue(seeded.name)).toBe(seeded.value)
    expect(await repository.findValue('unknown')).toBeNull()
  })

  it('should update a setting', async () => {
    const seeded = await repository.seedEntry()

    await repository.update(seeded.name, seeded.value + 'new')

    const settings = await repository.findAll()
    const updated = settings.find((s) => s.name === seeded.name)

    expect(updated?.value).toBe(seeded.value + 'new')
  })

  it('should delete a setting', async () => {
    const seeded = await repository.seedEntry()
    let settings = await repository.findAll()
    let foundSetting = settings.find((s) => s.name === seeded.name)
    expect(foundSetting).toBeDefined()
    await repository.deleteEntry(seeded.name)

    settings = await repository.findAll()
    foundSetting = settings.find((s) => s.name === seeded.name)
    expect(foundSetting).not.toBeDefined()
  })
})
