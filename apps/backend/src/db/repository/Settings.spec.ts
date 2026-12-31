import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import SettingsTestRepository from '../../../tests/db/repositories/SettingsTest'
import getDrizzleClient, {
  DrizzleSetup,
} from '../../../tests/setup/getDrizzleClient'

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
    // Seed
    await repository.seedEntry({ name: 'setting1', value: 'value1' })
    await repository.seedEntry({ name: 'setting2', value: 'value2' })

    const settings = await repository.findAll()

    expect(settings).toHaveLength(2)
    expect(settings).toContainEqual({ name: 'setting1', value: 'value1' })
    expect(settings).toContainEqual({ name: 'setting2', value: 'value2' })
  })

  it('should update a setting', async () => {
    // Seed
    await repository.seedEntry({
      name: 'updatableSetting',
      value: 'oldValue',
    })

    await repository.update('updatableSetting', 'newValue')

    const settings = await repository.findAll()
    const updated = settings.find((s) => s.name === 'updatableSetting')

    expect(updated?.value).toBe('newValue')
  })

  it('should delete a setting', async () => {
    await repository.seedEntry({ name: 'toDelete', value: 'value' })
    await repository.deleteEntry('toDelete')

    const settings = await repository.findAll()
    expect(settings).toHaveLength(0)
  })
})
