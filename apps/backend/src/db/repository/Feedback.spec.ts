import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('FeedbackRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: FeedbackTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new FeedbackTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all feedback entries', async () => {
    await repository.seedEntry()
    await repository.seedEntry()

    const feedback = await repository.findAll()
    expect(feedback.length).toBeGreaterThanOrEqual(2)
  })

  it('should find by id', async () => {
    const seeded = await repository.seedEntry()
    const entry = await repository.findById(seeded.id)
    expect(entry?.feedback).toBe(seeded.feedback)
  })

  it('should create feedback', async () => {
    const data = {
      ip: '1.1.1.1',
      username: randomUUID(),
      feedback: 'new',
      createdAt: new Date(),
    }
    const entry = await repository.create(data)
    expect(entry.feedback).toBe('new')
  })

  it('should update feedback', async () => {
    const seeded = await repository.seedEntry({ feedback: 'old' })
    await repository.update(seeded.id, { feedback: 'new' })
    const entry = await repository.findById(seeded.id)
    expect(entry?.feedback).toBe('new')
  })

  it('should remove feedback', async () => {
    const seeded = await repository.seedEntry()
    const removed = await repository.remove(seeded.id)
    expect(removed).toBe(true)
    const entry = await repository.findById(seeded.id)
    expect(entry).toBeNull()
  })
})
