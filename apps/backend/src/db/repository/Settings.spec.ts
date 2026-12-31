import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import SettingsRepository from './Settings'
import settingsTable from '../schema/independent/settings'
import getDrizzleClient, {
  DrizzleSetup,
} from '../../../tests/setup/getDrizzleClient'

describe('SettingsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: SettingsRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new SettingsRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all settings', async () => {
    // Seed
    await drizzleSetup.db
      .insert(settingsTable)
      .values([
        { name: 'setting1', value: 'value1' },
        { name: 'setting2', value: 'value2' },
      ])
      .execute()

    const settings = await repository.findAll()

    expect(settings).toHaveLength(2)
    expect(settings).toContainEqual({ name: 'setting1', value: 'value1' })
    expect(settings).toContainEqual({ name: 'setting2', value: 'value2' })
  })

  it('should update a setting', async () => {
    // Seed
    await drizzleSetup.db
      .insert(settingsTable)
      .values({
        name: 'updatableSetting',
        value: 'oldValue',
      })
      .execute()

    await repository.update('updatableSetting', 'newValue')

    const settings = await repository.findAll()
    const updated = settings.find((s) => s.name === 'updatableSetting')

    expect(updated?.value).toBe('newValue')
  })
})
