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
    const seeded = await repository.seedEntry()
    const entry = await repository.findById(seeded.id)
    expect(entry?.name).toBe(seeded.name)
  })

  it('should find by name and language', async () => {
    const seeded = await repository.seedEntry({ language: 'de' })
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
    const name = randomUUID()
    await repository.create({ name, language: 'en', content: 'txt' })
    const entry = await repository.findByNameAndLanguage(name, 'en')
    expect(entry?.content).toBe('txt')
  })

  it('should not create a second entry with the same name and language', async () => {
    const seeded = await repository.seedEntry({ language: 'en' })

    await expect(
      repository.create({ name: seeded.name, language: 'en', content: 'txt' }),
    ).rejects.toThrow()
    // the same name in another language is fine
    await repository.create({ name: seeded.name, language: 'de', content: '' })
  })

  it('should update a markup content entry', async () => {
    const seeded = await repository.seedEntry({ content: 'old' })
    const fields = { name: seeded.name, language: 'de', content: 'new' }
    expect(await repository.update(seeded.id, fields)).toBe(true)
    const entry = await repository.findById(seeded.id)
    expect(entry?.content).toBe('new')
    // a save without a change still finds the entry
    expect(await repository.update(seeded.id, fields)).toBe(true)
  })

  it('should resolve false when updating an entry that does not exist', async () => {
    const seeded = await repository.seedEntry()
    await repository.remove(seeded.id)
    expect(
      await repository.update(seeded.id, {
        name: seeded.name,
        language: 'de',
        content: 'new',
      }),
    ).toBe(false)
  })

  it('should remove a markup content entry', async () => {
    const seeded = await repository.seedEntry()
    const removed = await repository.remove(seeded.id)
    expect(removed).toBe(true)
    const entry = await repository.findById(seeded.id)
    expect(entry).toBeNull()
  })

  it('should create a missing page with the initial content and the text', async () => {
    const name = randomUUID()
    await repository.append(name, 'de', '\n\n## Q\n\nA\n', '# FAQ')
    const entry = await repository.findByNameAndLanguage(name, 'de')
    expect(entry?.content).toBe('# FAQ\n\n## Q\n\nA\n')
  })

  it('should append to an existing page', async () => {
    const seeded = await repository.seedEntry({
      language: 'de',
      content: '# FAQ',
    })
    await repository.append(seeded.name, 'de', '\n\n## Q\n\nA\n', '# FAQ')
    const entry = await repository.findById(seeded.id)
    expect(entry?.content).toBe('# FAQ\n\n## Q\n\nA\n')
  })

  it('should keep both sections of appends at the same time', async () => {
    const name = randomUUID()
    await Promise.all([
      repository.append(name, 'de', '\n\n## One\n\nA\n', '# FAQ'),
      repository.append(name, 'de', '\n\n## Two\n\nB\n', '# FAQ'),
    ])
    const entry = await repository.findByNameAndLanguage(name, 'de')
    expect(entry?.content).toContain('## One')
    expect(entry?.content).toContain('## Two')
    expect(entry?.content.startsWith('# FAQ')).toBe(true)
  })
})
