import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import MarkupContentTestRepository from '~/tests/db/repositories/MarkupContentTest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import isReferencedRow from '../isReferencedRow'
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

  it('should refuse to remove a file a download uses with a referenced row error', async () => {
    const seeded = await repository.seedEntry()
    const downloads = new DownloadsTestRepository(drizzleSetup.db)
    const download = await downloads.seedEntry({
      fileId: seeded.id,
      imageId: seeded.id,
    })

    const error = await repository.remove(seeded.id).catch((e: unknown) => e)
    expect(isReferencedRow(error)).toBe(true)
    expect(await repository.findById(seeded.id)).not.toBeNull()

    await downloads.deleteEntry(download.id)
    expect(await repository.remove(seeded.id)).toBe(true)
  })

  describe('removeUnreferenced', () => {
    const seedImage = async () =>
      await repository.seedEntry({ filePath: `/images/${randomUUID()}.png` })

    it('should keep an image a text still names and remove it once none does', async () => {
      const image = await seedImage()
      const markup = new MarkupContentTestRepository(drizzleSetup.db)
      const german = await markup.seedEntry({
        content: `![](/public${image.filePath})`,
      })
      const english = await markup.seedEntry({
        name: german.name,
        language: 'en',
        content: `Text ![shot](/public${image.filePath}) after`,
      })

      expect(await repository.removeUnreferenced(image.filePath)).toBe(false)
      await markup.deleteEntry(german.id)
      // the other language still names it
      expect(await repository.removeUnreferenced(image.filePath)).toBe(false)
      expect(await repository.findById(image.id)).not.toBeNull()

      await markup.deleteEntry(english.id)
      expect(await repository.removeUnreferenced(image.filePath)).toBe(true)
      expect(await repository.findById(image.id)).toBeNull()
    })

    it('should keep a file a row references by its id', async () => {
      const image = await seedImage()
      const downloads = new DownloadsTestRepository(drizzleSetup.db)
      const download = await downloads.seedEntry({
        fileId: image.id,
        imageId: image.id,
      })

      expect(await repository.removeUnreferenced(image.filePath)).toBe(false)
      expect(await repository.findById(image.id)).not.toBeNull()

      await downloads.deleteEntry(download.id)
      expect(await repository.removeUnreferenced(image.filePath)).toBe(true)
    })

    it('should keep an image a link column names by its absolute url', async () => {
      const image = await seedImage()
      const sponsors = new SponsorsTestRepository(drizzleSetup.db)
      const sponsor = await sponsors.seedEntry({
        link: `https://lan.example/api/public${image.filePath}?v=1`,
      })

      expect(await repository.removeUnreferenced(image.filePath)).toBe(false)

      await sponsors.deleteEntry(sponsor.id)
      expect(await repository.removeUnreferenced(image.filePath)).toBe(true)
    })

    it('should not take a link to another folder for a link to the image', async () => {
      const image = await seedImage()
      const markup = new MarkupContentTestRepository(drizzleSetup.db)
      const other = await markup.seedEntry({
        content: `![](/public/files${image.filePath})`,
      })

      expect(await repository.removeUnreferenced(image.filePath)).toBe(true)
      await markup.deleteEntry(other.id)
    })

    it('should answer false for a path without a file row', async () => {
      expect(
        await repository.removeUnreferenced(`/images/${randomUUID()}.png`),
      ).toBe(false)
    })
  })

  describe('the mark of an unnamed image', () => {
    const cutoff = new Date('2026-12-28T12:00:00Z')
    const seedImage = async () =>
      await repository.seedEntry({ filePath: `/images/${randomUUID()}.png` })

    it('should find the images marked at the cutoff or earlier, not the later ones', async () => {
      const old = await seedImage()
      const fresh = await seedImage()
      const unmarked = await seedImage()
      await repository.markUnreferenced([old.filePath], cutoff)
      await repository.markUnreferenced(
        [fresh.filePath],
        new Date('2026-12-28T12:00:01Z'),
      )

      const paths = await repository.findMarkedSince(cutoff)

      expect(paths).toContain(old.filePath)
      expect(paths).not.toContain(fresh.filePath)
      expect(paths).not.toContain(unmarked.filePath)
      await Promise.all(
        [old, fresh, unmarked].map(({ id }) => repository.deleteEntry(id)),
      )
    })

    it('should mark nothing for an empty list', async () => {
      await expect(
        repository.markUnreferenced([], cutoff),
      ).resolves.toBeUndefined()
    })

    it('should clear an old mark but keep one a later save set', async () => {
      const image = await seedImage()
      await repository.markUnreferenced([image.filePath], cutoff)
      await repository.clearMark(image.filePath, cutoff)
      expect(await repository.findMark(image.id)).toBeNull()

      const later = new Date('2026-12-29T08:00:00Z')
      await repository.markUnreferenced([image.filePath], later)
      await repository.clearMark(image.filePath, cutoff)
      expect(await repository.findMark(image.id)).toEqual(later)
      await repository.deleteEntry(image.id)
    })
  })
})
