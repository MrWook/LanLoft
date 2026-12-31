import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('DownloadsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let downloadsRepository: DownloadsTestRepository
  let filesRepository: FilesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    downloadsRepository = new DownloadsTestRepository(drizzleSetup.db)
    filesRepository = new FilesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all downloads with file info', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const checksum = 'cd'.repeat(32)
    const seeded = await downloadsRepository.seedEntry({
      description: 'Needed for the tournament',
      fileId: file.id,
      imageId: image.id,
      size: 9 * 1024 * 1024 * 1024,
      checksum,
    })

    const downloads = await downloadsRepository.findAll()
    expect(downloads).toHaveLength(1)
    expect(downloads[0].name).toBe(seeded.name)
    expect(downloads[0].description).toBe('Needed for the tournament')
    expect(downloads[0].filename).toBe(file.name)
    expect(downloads[0].imageName).toBe(image.name)
    expect(downloads[0].url).toBeNull()
    // above the int range, which the bigint column holds
    expect(downloads[0].size).toBe(9 * 1024 * 1024 * 1024)
    expect(downloads[0].checksum).toBe(checksum)
  })

  it('should count only the must-have downloads', async () => {
    // The specs share one database, so the count is read against what is there already.
    const before = await downloadsRepository.countMustHaves()
    const file = await filesRepository.seedEntry()
    await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      isMustHave: true,
    })
    await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      isMustHave: true,
    })
    await downloadsRepository.seedEntry({ fileId: file.id, imageId: file.id })

    expect(await downloadsRepository.countMustHaves()).toBe(before + 2)
  })

  it('should count each fetch of a download and return the count', async () => {
    const file = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
    })

    await downloadsRepository.countFetch(seeded.id)
    await Promise.all([
      downloadsRepository.countFetch(seeded.id),
      downloadsRepository.countFetch(seeded.id),
    ])

    const downloads = await downloadsRepository.findAll()
    expect(downloads.find(({ id }) => id === seeded.id)?.fetchCount).toBe(3)
  })

  it('should store a link download without a file', async () => {
    const image = await filesRepository.seedEntry()
    const checksum = 'ab'.repeat(32)
    const created = await downloadsRepository.create({
      name: randomUUID(),
      fileId: null,
      imageId: image.id,
      url: 'smb://nas/games',
      size: 6 * 1024 * 1024 * 1024,
      checksum,
    })

    const entry = await downloadsRepository.findById(created.id)
    expect(entry?.fileId).toBeNull()
    expect(entry?.filename).toBeNull()
    expect(entry?.filePath).toBeNull()
    expect(entry?.url).toBe('smb://nas/games')
    expect(entry?.size).toBe(6 * 1024 * 1024 * 1024)
    expect(entry?.checksum).toBe(checksum)
  })

  it('should find by id', async () => {
    const file = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
    })

    const download = await downloadsRepository.findById(seeded.id)
    expect(download?.name).toBe(seeded.name)
    expect(download?.description).toBeNull()
    expect(download?.filename).toBe(file.name)
  })

  it('should create a download', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const newName = randomUUID()
    const seeded = await downloadsRepository.create({
      name: newName,
      description: 'Needed for the tournament',
      fileId: file.id,
      imageId: image.id,
      size: 9,
      checksum: 'ef'.repeat(32),
    })
    const entry = await downloadsRepository.findById(seeded.id)
    expect(entry?.name).toBe(newName)
    expect(entry?.description).toBe('Needed for the tournament')
    expect(entry?.filename).toBe(file.name)
    expect(entry?.url).toBeNull()
    expect(entry?.size).toBe(9)
    expect(entry?.checksum).toBe('ef'.repeat(32))
  })

  it('should edit a download and return the files it held before', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const newImage = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      name: randomUUID(),
      fileId: file.id,
      imageId: image.id,
    })
    const newName = randomUUID()
    const previous = await downloadsRepository.edit(seeded.id, {
      name: newName,
      fileId: null,
      imageId: newImage.id,
      url: 'smb://nas/games',
    })
    expect(previous).toEqual({
      fileId: file.id,
      imageId: image.id,
      filePath: file.filePath,
      imagePath: image.filePath,
    })
    const entry = await downloadsRepository.findById(seeded.id)
    expect(entry?.name).toBe(newName)
    expect(entry?.fileId).toBeNull()
    expect(entry?.imageId).toBe(newImage.id)
    expect(entry?.url).toBe('smb://nas/games')
  })

  it('should edit nothing when the download is gone', async () => {
    expect(
      await downloadsRepository.edit(2_000_000_000, { name: randomUUID() }),
    ).toBeNull()
  })

  it('should remove a download with its file rows and return the files it held', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: image.id,
    })
    const removed = await downloadsRepository.remove(seeded.id)
    expect(removed).toEqual({
      fileId: file.id,
      imageId: image.id,
      filePath: file.filePath,
      imagePath: image.filePath,
    })
    expect(await downloadsRepository.findById(seeded.id)).toBeNull()
    expect(await filesRepository.findById(file.id)).toBeNull()
    expect(await filesRepository.findById(image.id)).toBeNull()
  })

  it('should remove the files an edit swapped in, not the ones it replaced', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const newFile = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: image.id,
    })
    await downloadsRepository.edit(seeded.id, { fileId: newFile.id })
    const removed = await downloadsRepository.remove(seeded.id)
    expect(removed?.fileId).toBe(newFile.id)
    expect(removed?.filePath).toBe(newFile.filePath)
    expect(await filesRepository.findById(newFile.id)).toBeNull()
    expect(await filesRepository.findById(image.id)).toBeNull()
    // The replaced file is the edit's to release, its row is not the remove's
    expect(await filesRepository.findById(file.id)).not.toBeNull()
  })

  it('should answer null and leave the file rows when the download is gone', async () => {
    const file = await filesRepository.seedEntry()
    const removed = await downloadsRepository.remove(2_000_000_000)
    expect(removed).toBeNull()
    expect(await filesRepository.findById(file.id)).not.toBeNull()
  })
})
