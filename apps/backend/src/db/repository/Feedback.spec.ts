import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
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

  it('should store a feedback with ratings only', async () => {
    const entry = await repository.create({
      ip: '1.1.1.1',
      username: randomUUID(),
      ratingFood: 4,
      createdAt: new Date(),
    })

    expect(entry.feedback).toBeNull()
    expect(entry.ratingFood).toBe(4)
    expect(entry.ratingOverall).toBeNull()
  })

  it('should remove feedback', async () => {
    const seeded = await repository.seedEntry()
    const removed = await repository.remove(seeded.id)
    expect(removed).toBe(true)
    const entry = await repository.findById(seeded.id)
    expect(entry).toBeNull()
  })
})

// The summary reads every row, so its spec gets a database of its own: the repository specs share the first one and run in parallel
describe('FeedbackRepository summary', () => {
  let isolated: IsolatedDatabase
  let summaryRepository: FeedbackTestRepository

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    summaryRepository = new FeedbackTestRepository(isolated.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  it('should average per scale and skip the nulls', async () => {
    await summaryRepository.seedEntry({ ratingFood: 5, ratingOverall: 4 })
    await summaryRepository.seedEntry({ ratingFood: 2, ratingNetwork: 3 })
    await summaryRepository.seedEntry({ feedback: null })

    const summary = await summaryRepository.summary()

    expect(summary).toEqual({
      food: { average: 3.5, count: 2 },
      network: { average: 3, count: 1 },
      organisation: { average: null, count: 0 },
      overall: { average: 4, count: 1 },
    })
  })
})
