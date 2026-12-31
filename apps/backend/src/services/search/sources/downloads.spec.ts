import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import downloadSource from './downloads'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('downloadSource', () => {
  let drizzleSetup: DrizzleSetup
  let downloads: DownloadsTestRepository
  let files: FilesTestRepository
  const downloadIds: number[] = []
  let fileId: number

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    downloads = new DownloadsTestRepository(drizzleSetup.db)
    files = new FilesTestRepository(drizzleSetup.db)
    fileId = (await files.seedEntry()).id
  })

  afterAll(async () => {
    for (const id of downloadIds) {
      await downloads.deleteEntry(id)
    }
    await files.deleteEntry(fileId)
    await drizzleSetup.stop()
  })

  const seed = async (name: string, description: string | null = null) => {
    const entry = await downloads.seedEntry({
      name,
      description,
      fileId,
      imageId: fileId,
    })
    downloadIds.push(entry.id)
    return entry
  }

  it('should take a percent sign literally', async () => {
    const word = uniqueWord()
    const match = await seed(`${word}50% off`)
    await seed(`${word}500 off`)

    const hits = await downloadSource.find(
      drizzleSetup.db,
      toQuery(`${word}50%`),
    )

    expect(hits.map((hit) => hit.id)).toEqual([String(match.id)])
    expect(hits[0].path).toBe(`/general/downloads?highlight=${match.id}`)
  })

  it('should answer five hits, those with the match in the name first', async () => {
    const word = uniqueWord()
    const byDescription: number[] = []
    for (let index = 0; index < 3; index++) {
      byDescription.push((await seed(`a${index}-${uniqueWord()}`, word)).id)
    }
    const byName: number[] = []
    for (let index = 0; index < 3; index++) {
      byName.push((await seed(`z${index}-${word}`)).id)
    }

    const hits = await downloadSource.find(drizzleSetup.db, toQuery(word))

    expect(hits).toHaveLength(5)
    // the names sort after the others, but the match in the name comes first
    expect(hits.slice(0, 3).map((hit) => hit.id)).toEqual(byName.map(String))
    expect(hits.slice(3).every((hit) => hit.excerpt === word)).toBe(true)
  })
})
