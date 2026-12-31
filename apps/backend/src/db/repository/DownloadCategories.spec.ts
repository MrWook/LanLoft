import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import DownloadCategoriesTestRepository from '~/tests/db/repositories/DownloadCategoriesTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import downloadsTable from '../schema/independent/downloads'
import gamesTable from '../schema/independent/games'

describe('DownloadCategoriesRepository', () => {
  // A database of its own: the downloads of this spec would break the specs that count the shared one
  let drizzleSetup: IsolatedDatabase
  let repository: DownloadCategoriesTestRepository
  let downloadsRepository: DownloadsTestRepository
  let filesRepository: FilesTestRepository
  let gamesRepository: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await createIsolatedDatabase()
    repository = new DownloadCategoriesTestRepository(drizzleSetup.db)
    downloadsRepository = new DownloadsTestRepository(drizzleSetup.db)
    filesRepository = new FilesTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await repository.deleteAll()
    await drizzleSetup.stop()
  })

  it('puts a new category at the end', async () => {
    await repository.seedEntry({ name: 'A', position: 4 })

    const created = await repository.create('B')

    expect(created).toMatchObject({ name: 'B', position: 5 })
    expect((await repository.findAll()).map(({ name }) => name)).toEqual([
      'A',
      'B',
    ])
  })

  it('starts at position 0 without categories', async () => {
    expect((await repository.create('A')).position).toBe(0)
  })

  it('renames, and reports an unknown category', async () => {
    const seeded = await repository.seedEntry({ name: 'Old' })

    expect(await repository.rename(seeded.id, 'New')).toBe(true)
    expect(await repository.rename(seeded.id + 1000, 'New')).toBe(false)
    expect((await repository.findAll()).map(({ name }) => name)).toEqual([
      'New',
    ])
  })

  it('reorders by the whole list and refuses one that misses a category', async () => {
    const a = await repository.seedEntry({ name: 'A', position: 0 })
    const b = await repository.seedEntry({ name: 'B', position: 1 })
    const c = await repository.seedEntry({ name: 'C', position: 2 })

    expect(await repository.reorder([c.id, a.id])).toBe(false)
    expect(await repository.reorder([c.id, a.id, a.id])).toBe(false)
    expect(await repository.reorder([c.id, a.id, b.id])).toBe(true)

    expect((await repository.findAll()).map(({ name }) => name)).toEqual([
      'C',
      'A',
      'B',
    ])
  })

  it("sets its downloads' category to null when a category in use is deleted", async () => {
    const category = await repository.seedEntry()
    const file = await filesRepository.seedEntry()
    const download = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      categoryId: category.id,
    })

    expect(await repository.remove(category.id)).toBe(true)
    expect(await repository.remove(category.id)).toBe(false)

    const found = await downloadsRepository.findById(download.id)
    expect(found?.categoryId).toBeNull()
    expect(found?.categoryName).toBeNull()
  })

  it('follows a renamed game and lets go of a deleted one', async () => {
    const game = await gamesRepository.seedEntry()
    const file = await filesRepository.seedEntry()
    const download = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      gameName: game.name,
    })

    const renamed = randomUUID()
    await drizzleSetup.db
      .update(gamesTable)
      .set({ name: renamed })
      .where(eq(gamesTable.name, game.name))
      .execute()
    expect((await downloadsRepository.findById(download.id))?.gameName).toBe(
      renamed,
    )

    await gamesRepository.deleteEntry(renamed)
    expect(
      (await downloadsRepository.findById(download.id))?.gameName,
    ).toBeNull()
    const [row] = await drizzleSetup.db
      .select({ isMustHave: downloadsTable.isMustHave })
      .from(downloadsTable)
      .where(eq(downloadsTable.id, download.id))
      .execute()
    expect(row.isMustHave).toBe(false)
  })

  it('finds the downloads of a game only', async () => {
    const game = await gamesRepository.seedEntry()
    const file = await filesRepository.seedEntry()
    const mine = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      gameName: game.name,
    })
    await downloadsRepository.seedEntry({ fileId: file.id, imageId: file.id })

    const found = await downloadsRepository.findAll(game.name)

    expect(found.map(({ id }) => id)).toEqual([mine.id])
  })
})
