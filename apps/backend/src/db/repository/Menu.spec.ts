import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import MenuTestRepository from '~/tests/db/repositories/MenuTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('MenuRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: MenuTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new MenuTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all menu entries', async () => {
    const m1 = await repository.seedEntry({ titleKey: 'm1' })
    const m2 = await repository.seedEntry({ titleKey: 'm2' })

    const entries = await repository.findAll()
    expect(entries).toHaveLength(2)
    expect(entries.map((e) => e.titleKey)).toContain(m1.titleKey)
    expect(entries.map((e) => e.titleKey)).toContain(m2.titleKey)
  })

  it('should find active entries', async () => {
    const m1 = await repository.seedEntry({ titleKey: 'm1', isActive: true })
    await repository.seedEntry({ titleKey: 'm2', isActive: false })

    const entries = await repository.findActiveEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0].id).toBe(m1.id)
  })

  it('should activate an entry', async () => {
    const seeded = await repository.seedEntry({
      titleKey: 'm1',
      isActive: false,
    })
    await repository.activateEntry(seeded.id)
    const entries = await repository.findActiveEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0].id).toBe(seeded.id)
  })

  it('should deactivate an entry', async () => {
    const seeded = await repository.seedEntry({
      titleKey: 'm1',
      isActive: true,
    })
    await repository.deactivateEntry(seeded.id)
    const entries = await repository.findActiveEntries()
    expect(entries).toHaveLength(0)
  })
})
