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

  it('should update a download', async () => {
    const file = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      name: randomUUID(),
      fileId: file.id,
      imageId: file.id,
    })
    const newName = randomUUID()
    const newData = await downloadsRepository.update(seeded.id, {
      name: newName,
    })
    expect(newData?.name).toBe(newName)
  })

  it('should remove a download with its file rows', async () => {
    const file = await filesRepository.seedEntry()
    const image = await filesRepository.seedEntry()
    const seeded = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: image.id,
    })
    const removed = await downloadsRepository.remove(seeded.id, [
      file.id,
      image.id,
    ])
    expect(removed).toBe(true)
    expect(await downloadsRepository.findById(seeded.id)).toBeNull()
    expect(await filesRepository.findById(file.id)).toBeNull()
    expect(await filesRepository.findById(image.id)).toBeNull()
  })

  it('should leave the file rows when the download is gone', async () => {
    const file = await filesRepository.seedEntry()
    const removed = await downloadsRepository.remove(2_000_000_000, [file.id])
    expect(removed).toBe(false)
    expect(await filesRepository.findById(file.id)).not.toBeNull()
  })
})
