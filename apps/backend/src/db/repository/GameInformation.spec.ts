import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GameInformationTestRepository from '~/tests/db/repositories/GameInformationTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('GameInformationRepository', () => {
  let drizzleSetup: DrizzleSetup
  let gameInformationRepository: GameInformationTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    gameInformationRepository = new GameInformationTestRepository(
      drizzleSetup.db,
    )
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all without content by language', async () => {
    const g1 = await gameInformationRepository.seedEntry()
    const g2 = await gameInformationRepository.seedEntry()
    await gameInformationRepository.seedEntry()

    const results =
      await gameInformationRepository.findAllWithoutContentByLanguage('de')
    const foundEntries = results.filter((entry) => {
      return entry.name === g1.name || entry.name === g2.name
    })
    expect(foundEntries).toHaveLength(2)
    expect(foundEntries[0]).not.toHaveProperty('content')
  })

  it('should list the entries of a language sorted by name', async () => {
    const prefix = randomUUID()
    await gameInformationRepository.seedEntry({ name: `${prefix} b` })
    await gameInformationRepository.seedEntry({ name: `${prefix} A` })
    await gameInformationRepository.seedEntry({ name: `${prefix} c` })

    const results =
      await gameInformationRepository.findAllWithoutContentByLanguage('de')

    const names = results
      .map((entry) => entry.name)
      .filter((name) => name.startsWith(prefix))
    expect(names).toEqual([`${prefix} A`, `${prefix} b`, `${prefix} c`])
  })

  it('should find by slug and language', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry?.name).toBe(seeded.name)
  })

  it('should find by id', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const entry = await gameInformationRepository.findById(seeded.id)
    expect(entry?.slug).toBe(seeded.slug)
    expect(await gameInformationRepository.findById(-1)).toBeNull()
  })

  it('should allow the same slug once per language', async () => {
    const slug = randomUUID()
    const german = await gameInformationRepository.seedEntry({ slug })
    const english = await gameInformationRepository.seedEntry({
      slug,
      language: 'en',
    })

    expect(
      (await gameInformationRepository.findBySlugAndLanguage(slug, 'de'))?.id,
    ).toBe(german.id)
    expect(
      (await gameInformationRepository.findBySlugAndLanguage(slug, 'en'))?.id,
    ).toBe(english.id)
    await expect(
      gameInformationRepository.seedEntry({ slug, language: 'en' }),
    ).rejects.toThrow()
  })

  it('should create a game information entry', async () => {
    const newValue = {
      name: randomUUID(),
      slug: randomUUID(),
      language: 'de',
      content: randomUUID(),
    }
    await gameInformationRepository.create(newValue)
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      newValue.slug,
      newValue.language,
    )
    expect(entry).toBeDefined()
  })

  it('should update a game information entry', async () => {
    const newValue = {
      name: randomUUID(),
      slug: randomUUID(),
      language: 'de',
      content: randomUUID(),
    }
    const seeded = await gameInformationRepository.seedEntry()
    const updated = await gameInformationRepository.update(seeded.id, newValue)
    expect(updated).toBe(true)
    const entries =
      await gameInformationRepository.findAllWithoutContentByLanguage('de')
    const foundEntries = entries.find((entry) => {
      return entry.name === newValue.name
    })
    expect(foundEntries).toBeDefined()
  })

  it('should rename an entry together with its slug and link it to a game', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const name = randomUUID()
    const slug = randomUUID()

    await gameInformationRepository.update(seeded.id, {
      name,
      slug,
      etiId: 'cod2',
    })

    const entry = await gameInformationRepository.findById(seeded.id)
    expect(entry).toMatchObject({ name, slug, etiId: 'cod2' })
    const listed = (
      await gameInformationRepository.findAllWithoutContentByLanguage('de')
    ).find((listedEntry) => listedEntry.slug === slug)
    expect(listed).toEqual({ name, slug, etiId: 'cod2' })
  })

  it('should update content and raise its version', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const updated = await gameInformationRepository.updateContent(
      seeded.id,
      'new-content',
      0,
    )
    expect(updated).toBe('updated')
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry).toMatchObject({ content: 'new-content', version: 1 })
    // a save without a change still finds the entry
    expect(
      await gameInformationRepository.updateContent(
        seeded.id,
        'new-content',
        1,
      ),
    ).toBe('updated')
  })

  it('should not save over a content that changed since it was loaded', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    await gameInformationRepository.updateContent(seeded.id, 'first', 0)

    expect(
      await gameInformationRepository.updateContent(seeded.id, 'second', 0),
    ).toBe('changed')
    const entry = await gameInformationRepository.findById(seeded.id)
    expect(entry).toMatchObject({ content: 'first', version: 1 })
  })

  it('should let exactly one of two saves over the same version through', async () => {
    const seeded = await gameInformationRepository.seedEntry()

    const results = await Promise.all([
      gameInformationRepository.updateContent(seeded.id, 'one', 0),
      gameInformationRepository.updateContent(seeded.id, 'two', 0),
    ])

    expect([...results].sort()).toEqual(['changed', 'updated'])
  })

  it('should keep the version when the name is edited', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    await gameInformationRepository.update(seeded.id, {
      name: `renamed-${randomUUID()}`,
      slug: `renamed-${randomUUID()}`,
    })

    expect(
      await gameInformationRepository.updateContent(seeded.id, 'new', 0),
    ).toBe('updated')
  })

  it('should report that no entry was updated for an unknown id', async () => {
    expect(
      await gameInformationRepository.update(999999, {
        name: 'new',
        slug: 'new',
      }),
    ).toBe(false)
    expect(
      await gameInformationRepository.updateContent(999999, 'new-content', 0),
    ).toBe('notFound')
  })

  it('should remove a game information entry', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const removed = await gameInformationRepository.remove(
      seeded.slug,
      seeded.language,
    )
    expect(removed).toBe(true)
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry).toBeNull()
  })
})
