import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import AnnouncementsTestRepository from '~/tests/db/repositories/AnnouncementsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('AnnouncementsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: AnnouncementsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new AnnouncementsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should list the newest first, ties broken by id', async () => {
    await repository.seedEntry({
      message: 'a',
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'b',
      createdAt: new Date('2025-10-10T12:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'c',
      createdAt: new Date('2025-10-10T12:00:00.000Z'),
    })

    const entries = await repository.findNewest(null, 10)

    expect(entries.map((entry) => entry.message)).toEqual(['c', 'b', 'a'])
  })

  it('should list only announcements since the given date', async () => {
    await repository.seedEntry({
      message: 'before',
      createdAt: new Date('2019-11-20T23:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'after',
      createdAt: new Date('2019-11-21T08:00:00.000Z'),
    })

    const entries = await repository.findNewest(
      new Date('2019-11-21T00:00:00.000Z'),
      10,
    )

    expect(entries.map((entry) => entry.message)).toEqual(['after'])
  })

  it('should list at most the limit', async () => {
    await repository.seedEntry()
    await repository.seedEntry()
    await repository.seedEntry()

    const entries = await repository.findNewest(null, 2)

    expect(entries).toHaveLength(2)
  })

  it('should create an announcement', async () => {
    const createdAt = new Date('2025-10-10T10:00:00.000Z')

    const created = await repository.create({
      message: 'Pizza ist da',
      createdAt,
    })

    const [entry] = await repository.findNewest(null, 10)
    expect(entry.id).toBe(created.id)
    expect(entry.message).toBe('Pizza ist da')
    expect(entry.createdAt).toEqual(createdAt)
  })

  it('should store 280 characters including emoji and umlauts', async () => {
    const message = 'ä'.repeat(140) + '🍕'.repeat(140)

    await repository.create({ message, createdAt: new Date() })

    const [entry] = await repository.findNewest(null, 10)
    expect(entry.message).toBe(message)
  })

  it('should remove an announcement', async () => {
    const seeded = await repository.seedEntry()

    expect(await repository.remove(seeded.id)).toBe(true)
    expect(await repository.remove(seeded.id)).toBe(false)
  })
})
