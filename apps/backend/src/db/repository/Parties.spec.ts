import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import PartiesTestRepository, {
  emptyRecap,
} from '~/tests/db/repositories/PartiesTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

describe('PartiesRepository', () => {
  let isolated: IsolatedDatabase
  let repository: PartiesTestRepository
  let ids: number[] = []

  const insert = async (name: string, start: string, end: string) => {
    const id = await repository.insert({
      name,
      start: new Date(start),
      end: new Date(end),
      recap: emptyRecap(),
    })
    ids.push(id)
    return id
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    repository = new PartiesTestRepository(isolated.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  afterEach(async () => {
    for (const id of ids) {
      await repository.deleteEntry(id)
    }
    ids = []
  })

  afterAll(async () => {
    await isolated.stop()
  })

  it('finds the id of the newest party', async () => {
    const first = await insert(
      'A',
      '2024-05-01T10:00:00Z',
      '2024-05-02T10:00:00Z',
    )
    expect(await repository.findLastId()).toBe(first)
    const second = await insert(
      'B',
      '2023-05-01T10:00:00Z',
      '2023-05-02T10:00:00Z',
    )
    expect(await repository.findLastId()).toBe(second)
  })

  it('finds 0 before the first party', async () => {
    expect(await repository.findLastId()).toBe(0)
  })

  it('lists newest first', async () => {
    const old = await insert(
      'Old',
      '2024-05-01T10:00:00Z',
      '2024-05-03T10:00:00Z',
    )
    const recent = await insert(
      'Recent',
      '2025-05-01T10:00:00Z',
      '2025-05-03T10:00:00Z',
    )

    expect(await repository.findAll()).toEqual([
      {
        id: recent,
        name: 'Recent',
        start: new Date('2025-05-01T10:00:00Z'),
        end: new Date('2025-05-03T10:00:00Z'),
        attendees: 0,
        tournaments: 0,
      },
      {
        id: old,
        name: 'Old',
        start: new Date('2024-05-01T10:00:00Z'),
        end: new Date('2024-05-03T10:00:00Z'),
        attendees: 0,
        tournaments: 0,
      },
    ])
  })

  it('lists the registered attendees and the tournaments of each recap', async () => {
    const podium = [{ place: 1, name: 'A' }]
    const id = await repository.insert({
      name: 'Counted',
      start: new Date('2025-05-01T10:00:00Z'),
      end: new Date('2025-05-03T10:00:00Z'),
      recap: {
        ...emptyRecap(),
        attendees: { registered: 42, checkedIn: 30 },
        tournaments: [
          { name: 'Cup', game: null, podium },
          { name: 'League', game: null, podium },
        ],
      },
    })
    ids.push(id)

    const parties = await repository.findAll()

    expect(parties.find((party) => party.id === id)).toMatchObject({
      attendees: 42,
      tournaments: 2,
    })
  })

  it('stores and reads the recap JSON', async () => {
    const recap = {
      ...emptyRecap(),
      topGames: [{ name: randomUUID(), players: 4 }],
      tournaments: [
        {
          name: 'Cup',
          game: null,
          podium: [
            { place: 1, name: 'A' },
            { place: 2, name: 'B' },
            { place: 3, name: 'C' },
          ],
        },
      ],
    }
    const id = await repository.insert({
      name: 'With recap',
      start: new Date('2025-05-01T10:00:00Z'),
      end: new Date('2025-05-03T10:00:00Z'),
      recap,
    })
    ids.push(id)

    const row = await repository.findById(id)

    expect(row?.recap).toEqual(recap)
    expect(row?.name).toBe('With recap')
    expect(row?.createdAt).toBeInstanceOf(Date)
  })

  it('finds no party that does not exist', async () => {
    expect(await repository.findById(999_999)).toBeNull()
  })
  it('findLastArchivedAt should return the newest createdAt or null', async () => {
    expect(await repository.findLastArchivedAt()).toBeNull()
    const old = await insert(
      'Old',
      '2024-05-01T10:00:00Z',
      '2024-05-03T10:00:00Z',
    )
    const recent = await insert(
      'Recent',
      '2025-05-01T10:00:00Z',
      '2025-05-03T10:00:00Z',
    )
    await repository.setCreatedAt(recent, new Date('2026-11-26T09:00:00Z'))
    await repository.setCreatedAt(old, new Date('2026-11-27T09:00:00Z'))

    expect(await repository.findLastArchivedAt()).toEqual(
      new Date('2026-11-27T09:00:00Z'),
    )
  })
})
