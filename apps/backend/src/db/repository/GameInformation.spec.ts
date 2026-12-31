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

  it('should find by slug and language', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry?.name).toBe(seeded.name)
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
    await gameInformationRepository.update(seeded.id, newValue)
    const entries =
      await gameInformationRepository.findAllWithoutContentByLanguage('de')
    const foundEntries = entries.find((entry) => {
      return entry.name === newValue.name
    })
    expect(foundEntries).toBeDefined()
  })

  it('should update name', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    await gameInformationRepository.updateName(seeded.id, 'new-name')
    const entries =
      await gameInformationRepository.findAllWithoutContentByLanguage('de')
    const foundEntry = entries.find((entry) => {
      return entry.name === 'new-name'
    })
    expect(foundEntry).toBeDefined()
  })

  it('should update content', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    await gameInformationRepository.updateContent(seeded.id, 'new-content')
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry?.content).toBe('new-content')
  })

  it('should remove a game information entry', async () => {
    const seeded = await gameInformationRepository.seedEntry()
    await gameInformationRepository.remove(seeded.slug, seeded.language)
    const entry = await gameInformationRepository.findBySlugAndLanguage(
      seeded.slug,
      seeded.language,
    )
    expect(entry).toBeNull()
  })
})
