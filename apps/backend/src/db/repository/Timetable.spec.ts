import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('TimetableRepository', () => {
  let drizzleSetup: DrizzleSetup
  let timetableRepository: TimetableTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    timetableRepository = new TimetableTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all timetable entries', async () => {
    const e1 = await timetableRepository.seedEntry()
    const e2 = await timetableRepository.seedEntry()

    const entries = await timetableRepository.findAll()
    const foundEntries = entries.filter((entry) => {
      return entry.title === e1.title || entry.title === e2.title
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find entries using find()', async () => {
    const seeded = await timetableRepository.seedEntry()
    const entry = await timetableRepository.findById(seeded.id)
    expect(entry?.title).toBe(seeded.title)
  })

  it('should create a timetable entry', async () => {
    const seeded = await timetableRepository.create({
      title: 'new',
      details: 'desc',
      start: new Date(),
      end: new Date(),
    })
    const entry = await timetableRepository.findById(seeded.id)
    expect(entry?.title).toBe('new')
  })

  it('should update a timetable entry', async () => {
    const seeded = await timetableRepository.seedEntry({ title: 'old' })
    const updated = await timetableRepository.update(seeded.id, {
      title: 'new',
      details: 'desc',
      start: new Date(),
      end: new Date(),
    })
    expect(updated).toBe('updated')
    const entry = await timetableRepository.findById(seeded.id)
    expect(entry?.title).toBe('new')
  })

  it('should move updatedAt forward with an edit', async () => {
    const seeded = await timetableRepository.seedEntry({ title: 'old' })
    const before = await timetableRepository.findById(seeded.id)
    await new Promise((resolve) => setTimeout(resolve, 20))
    await timetableRepository.update(seeded.id, { title: 'new' })
    const after = await timetableRepository.findById(seeded.id)
    expect(after?.updatedAt.getTime()).toBeGreaterThan(
      before?.updatedAt.getTime() ?? Infinity,
    )
  })

  it('should update an entry that is still as it was loaded', async () => {
    const seeded = await timetableRepository.seedEntry({ title: 'old' })
    const loaded = (await timetableRepository.findById(seeded.id))!

    const updated = await timetableRepository.update(
      seeded.id,
      { title: 'new' },
      loaded,
    )

    expect(updated).toBe('updated')
    expect((await timetableRepository.findById(seeded.id))?.title).toBe('new')
  })

  it('should refuse an edit of an entry that changed since it was loaded', async () => {
    const seeded = await timetableRepository.seedEntry({ title: 'old' })
    const loaded = (await timetableRepository.findById(seeded.id))!
    await timetableRepository.update(seeded.id, { title: 'other' })

    const updated = await timetableRepository.update(
      seeded.id,
      { title: 'new' },
      loaded,
    )

    expect(updated).toBe('changed')
    expect((await timetableRepository.findById(seeded.id))?.title).toBe('other')
  })

  it('should report that no entry was updated for an unknown id', async () => {
    const updated = await timetableRepository.update(999999, { title: 'new' })
    expect(updated).toBe('notFound')
  })

  it('should remove a timetable entry', async () => {
    const seeded = await timetableRepository.seedEntry()
    const removed = await timetableRepository.remove(seeded.id)
    expect(removed).toBe(true)
    const entries = await timetableRepository.findById(seeded.id)
    expect(entries).toBeNull()
  })
})
