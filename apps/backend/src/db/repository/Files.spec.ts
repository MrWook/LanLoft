import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('FilesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: FilesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new FilesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all files', async () => {
    const f1 = await repository.seedEntry()
    const f2 = await repository.seedEntry()

    const files = await repository.findAll()
    const foundEntries = files.filter((entry) => {
      return entry.name === f1.name || entry.name === f2.name
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find by id', async () => {
    const seeded = await repository.seedEntry()
    const file = await repository.findById(seeded.id)
    expect(file?.name).toBe(seeded.name)
  })

  it('should find by name', async () => {
    const seeded = await repository.seedEntry()
    const file = await repository.findByName(seeded.name)
    expect(file?.name).toBe(seeded.name)
  })

  it('should return null for an unknown name', async () => {
    const file = await repository.findByName(randomUUID())
    expect(file).toBeNull()
  })

  it('should create a file', async () => {
    await repository.create({ name: 'new', filePath: 'path' })
    const file = await repository.findByName('new')
    expect(file).toBeDefined()
  })

  it('should update a file', async () => {
    const seeded = await repository.seedEntry()
    const newName = randomUUID()
    await repository.update(seeded.id, { name: newName })
    const file = await repository.findById(seeded.id)
    expect(file?.name).toBe(newName)
  })

  it('should remove a file', async () => {
    const seeded = await repository.seedEntry()
    const removed = await repository.remove(seeded.id)
    expect(removed).toBe(true)
    const file = await repository.findById(seeded.id)
    expect(file).toBeNull()
  })
})
