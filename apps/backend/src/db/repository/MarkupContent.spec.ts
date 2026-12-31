import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import MarkupContentTestRepository from '~/tests/db/repositories/MarkupContentTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('MarkupContentRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: MarkupContentTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new MarkupContentTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find by id', async () => {
    const seeded = await repository.seedEntry({ name: 'n1' })
    const entry = await repository.findById(seeded.id)
    expect(entry?.name).toBe(seeded.name)
  })

  it('should find by name and language', async () => {
    const seeded = await repository.seedEntry({ name: 'n1', language: 'de' })
    const entry = await repository.findByNameAndLanguage(
      seeded.name,
      seeded.language,
    )
    expect(entry).toBeDefined()
    expect(entry?.name).toBe(seeded.name)
  })

  it('should not find an entry in another language', async () => {
    const seeded = await repository.seedEntry({
      name: randomUUID(),
      language: 'de',
    })
    const entry = await repository.findByNameAndLanguage(seeded.name, 'en')
    expect(entry).toBeNull()
  })

  it('should create a markup content entry', async () => {
    await repository.create({ name: 'new', language: 'en', content: 'txt' })
    const entry = await repository.findByNameAndLanguage('new', 'en')
    expect(entry?.content).toBe('txt')
  })

  it('should update a markup content entry', async () => {
    const seeded = await repository.seedEntry({ content: 'old' })
    await repository.update(seeded.id, {
      name: 'n1',
      language: 'de',
      content: 'new',
    })
    const entry = await repository.findById(seeded.id)
    expect(entry?.content).toBe('new')
  })

  it('should remove a markup content entry', async () => {
    const seeded = await repository.seedEntry()
    await repository.remove(seeded.id)
    const entry = await repository.findById(seeded.id)
    expect(entry).toBeNull()
  })
})
