import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import timetableSource from './timetable'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('timetableSource', () => {
  let drizzleSetup: DrizzleSetup
  let timetable: TimetableTestRepository
  const ids: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    timetable = new TimetableTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    for (const id of ids) {
      await timetable.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('should find an entry by its title or details, the title first', async () => {
    const word = uniqueWord()
    const byDetails = await timetable.seedEntry({
      title: 'Aaa',
      details: `Bring a ${word} along`,
    })
    const byTitle = await timetable.seedEntry({ title: `Zzz ${word}` })
    ids.push(byDetails.id, byTitle.id)

    const hits = await timetableSource.find(drizzleSetup.db, toQuery(word))

    expect(hits.map((hit) => hit.id)).toEqual([
      String(byTitle.id),
      String(byDetails.id),
    ])
    expect(hits[1].excerpt).toBe(`Bring a ${word} along`)
    expect(hits[1].path).toBe(`/gaming/timetable?highlight=${byDetails.id}`)
  })
})
