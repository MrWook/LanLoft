import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import GameInformationTestRepository from '~/tests/db/repositories/GameInformationTest'
import MarkupContentTestRepository from '~/tests/db/repositories/MarkupContentTest'
import ScreenPanelsTestRepository from '~/tests/db/repositories/ScreenPanelsTest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import {
  computeStorageUsage,
  createDatabaseQuery,
  createFileUseFinder,
  isStorageLow,
  readDatabaseSize,
  readDiskSpace,
  readStorageUsage,
  storageReserve,
  walkUploads,
  type FindFileUses,
  type WalkUploads,
} from './storageUsage'

const GIB = 1024 ** 3

const noUses: FindFileUses = async () => new Map()

describe('storageUsage', () => {
  let uploadDir: string

  beforeEach(() => {
    uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-storage-'))
  })

  afterEach(() => {
    fs.rmSync(uploadDir, { recursive: true, force: true })
  })

  const writeFile = (relative: string, size: number) => {
    const target = path.join(uploadDir, relative)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, Buffer.alloc(size))
  }

  it('should read free and total of the volume', async () => {
    const statfs = vi.fn(async () => ({ bavail: 25, bsize: 4096, blocks: 100 }))

    const disk = await readDiskSpace(uploadDir, statfs)

    expect(statfs).toHaveBeenCalledWith(uploadDir)
    expect(disk).toEqual({ free: 25 * 4096, total: 100 * 4096 })
  })

  it('should read the volume of the nearest existing folder for a missing one', async () => {
    const missing = path.join(uploadDir, 'not', 'there')

    const disk = await readDiskSpace(missing)

    expect(disk.total).toBeGreaterThan(0)
  })

  it('should sum the uploads and list the ten largest', async () => {
    for (let index = 1; index <= 12; index++) {
      writeFile(`files/file-${index.toString()}.bin`, index * 10)
    }
    writeFile('.private/help-desk/ticket.png', 5)

    const walk = await walkUploads(uploadDir)

    expect(walk.total).toBe(785)
    expect(walk.largest).toHaveLength(10)
    expect(walk.largest.at(0)).toEqual({
      path: '/files/file-12.bin',
      size: 120,
    })
    expect(walk.largest.at(-1)).toEqual({ path: '/files/file-3.bin', size: 30 })
  })

  it('should leave out the folders of a running upload, a restore and a backup', async () => {
    writeFile('files/kept.bin', 10)
    writeFile('.incoming/partial.bin', 500)
    writeFile('.restore-abc/uploads/big.bin', 700)
    writeFile('.backup-abc/files/kept.bin', 10)

    const walk = await walkUploads(uploadDir)

    expect(walk).toEqual({
      total: 10,
      largest: [{ path: '/files/kept.bin', size: 10 }],
    })
  })

  it('should answer 0 for an empty uploads folder', async () => {
    expect(await walkUploads(uploadDir)).toEqual({ total: 0, largest: [] })
    expect(await walkUploads(path.join(uploadDir, 'missing'))).toEqual({
      total: 0,
      largest: [],
    })
  })

  it('should compute the reserve as 1 GiB or 5 percent', () => {
    expect(storageReserve(10 * GIB)).toBe(GIB)
    expect(storageReserve(100 * GIB)).toBe(5 * GIB)
  })

  it('should call the volume low below 5 GiB or 10 percent', () => {
    expect(isStorageLow(4 * GIB, 20 * GIB)).toBe(true)
    expect(isStorageLow(6 * GIB, 20 * GIB)).toBe(false)
    expect(isStorageLow(30 * GIB, 500 * GIB)).toBe(true)
    expect(isStorageLow(60 * GIB, 500 * GIB)).toBe(false)
  })

  it('should read the database size from its rows', async () => {
    const query = vi.fn(async () => [
      { name: 'small', size: '100' },
      { name: 'big', size: 900 },
      { name: 'broken' },
    ])

    const database = await readDatabaseSize(query)

    expect(database).toEqual({
      total: 1000,
      largestTables: [
        { name: 'big', size: 900 },
        { name: 'small', size: 100 },
      ],
    })
  })

  it('should put everything together and add the backup needs', async () => {
    writeFile('files/a.bin', 50)
    const findUses: FindFileUses = async () =>
      new Map([
        ['/files/a.bin', { usedBy: 'download', link: '/general/downloads' }],
      ])

    const usage = await computeStorageUsage({
      uploadDir,
      query: async () => [{ name: 't', size: 200 }],
      findUses,
      statfs: async () => ({ bavail: 1, bsize: GIB, blocks: 100 }),
    })

    expect(usage).toEqual({
      disk: { free: GIB, total: 100 * GIB },
      uploads: {
        total: 50,
        largest: [
          {
            name: '/files/a.bin',
            size: 50,
            usedBy: 'download',
            link: '/general/downloads',
          },
        ],
      },
      database: { total: 200, largestTables: [{ name: 't', size: 200 }] },
      backupNeeds: 250,
      isLow: true,
    })
  })

  it('should list a file nobody references as unused', async () => {
    writeFile('files/orphan.bin', 7)

    const usage = await computeStorageUsage({
      uploadDir,
      query: async () => [],
      findUses: noUses,
    })

    expect(usage.uploads.largest).toEqual([
      { name: '/files/orphan.bin', size: 7, usedBy: 'unused', link: null },
    ])
  })

  it('should answer from the cache within a minute and read again after it', async () => {
    const fastify = {
      config: { APP_STATIC: { uploadPaths: { uploadPath: uploadDir } } },
      db: { execute: vi.fn(async () => [[], []]) },
    }
    const walk = vi.fn(async () => ({ total: 0, largest: [] }))
    let time = 1_000
    const options = { now: () => time, walk }

    // @ts-expect-error a stub with the parts the service reads
    await readStorageUsage(fastify, options)
    time += 59_000
    // @ts-expect-error a stub with the parts the service reads
    await readStorageUsage(fastify, options)
    expect(walk).toHaveBeenCalledTimes(1)

    time += 2_000
    // @ts-expect-error a stub with the parts the service reads
    await readStorageUsage(fastify, options)
    expect(walk).toHaveBeenCalledTimes(2)
  })

  it('should share one read between requests that arrive while it runs', async () => {
    const fastify = {
      config: { APP_STATIC: { uploadPaths: { uploadPath: uploadDir } } },
      db: { execute: vi.fn(async () => [[], []]) },
    }
    let finishWalk: () => void = () => undefined
    const walk = vi.fn(
      () =>
        new Promise<{ total: number; largest: [] }>((resolve) => {
          finishWalk = () => {
            resolve({ total: 0, largest: [] })
          }
        }),
    )

    // @ts-expect-error a stub with the parts the service reads
    const first = readStorageUsage(fastify, { walk })
    // @ts-expect-error a stub with the parts the service reads
    const second = readStorageUsage(fastify, { walk })
    await vi.waitFor(() => {
      expect(walk).toHaveBeenCalled()
    })
    finishWalk()

    expect(await first).toBe(await second)
    expect(walk).toHaveBeenCalledTimes(1)
  })

  it('should read again after a read failed', async () => {
    const fastify = {
      config: { APP_STATIC: { uploadPaths: { uploadPath: uploadDir } } },
      db: { execute: vi.fn(async () => [[], []]) },
    }
    const walk = vi
      .fn<WalkUploads>()
      .mockRejectedValueOnce(new Error('disk gone'))
      .mockResolvedValue({ total: 0, largest: [] })

    // @ts-expect-error a stub with the parts the service reads
    await expect(readStorageUsage(fastify, { walk })).rejects.toThrow(
      'disk gone',
    )
    // @ts-expect-error a stub with the parts the service reads
    await readStorageUsage(fastify, { walk })

    expect(walk).toHaveBeenCalledTimes(2)
  })

  describe('against the database', () => {
    let drizzleSetup: DrizzleSetup
    let files: FilesTestRepository
    let downloads: DownloadsTestRepository
    let sponsors: SponsorsTestRepository
    let markup: MarkupContentTestRepository
    let gameTexts: GameInformationTestRepository
    let feedback: FeedbackTestRepository
    let panels: ScreenPanelsTestRepository

    beforeAll(async () => {
      drizzleSetup = await getDrizzleClient()
      files = new FilesTestRepository(drizzleSetup.db)
      downloads = new DownloadsTestRepository(drizzleSetup.db)
      sponsors = new SponsorsTestRepository(drizzleSetup.db)
      markup = new MarkupContentTestRepository(drizzleSetup.db)
      gameTexts = new GameInformationTestRepository(drizzleSetup.db)
      feedback = new FeedbackTestRepository(drizzleSetup.db)
      panels = new ScreenPanelsTestRepository(drizzleSetup.db)
    })

    afterAll(async () => {
      await drizzleSetup.stop()
    })

    it('should read the database size', async () => {
      const database = await readDatabaseSize(
        createDatabaseQuery(drizzleSetup.db),
      )

      expect(database.total).toBeGreaterThan(0)
      expect(database.largestTables.length).toBeGreaterThan(0)
      expect(database.largestTables.length).toBeLessThanOrEqual(10)
    })

    it('should find an image in a game text and in a feedback', async () => {
      const unique = randomUUID()
      const gamePath = `/images/${unique}-game.png`
      const feedbackPath = `/images/${unique}-feedback.png`
      const gameText = await gameTexts.seedEntry({
        content: `![x](/public${gamePath})`,
      })
      const entry = await feedback.seedEntry({
        feedback: `see ![x](/public${feedbackPath})`,
      })

      try {
        const uses = await createFileUseFinder(drizzleSetup.db)([
          gamePath,
          feedbackPath,
        ])

        expect(uses.get(gamePath)).toEqual({ usedBy: 'markup', link: null })
        expect(uses.get(feedbackPath)).toEqual({
          usedBy: 'feedback',
          link: '/admin/feedback',
        })
      } finally {
        await gameTexts.deleteEntry(gameText.id)
        await feedback.deleteEntry(entry.id)
      }
    })

    it('should not call a file unused that a panel of the screen or its text still names', async () => {
      const unique = randomUUID()
      const imagePath = `/images/${unique}-panel.png`
      const textPath = `/images/${unique}-panel-text.png`
      const image = await files.seedEntry({ filePath: imagePath })
      const panel = await panels.seedEntry({
        imageFileId: image.id,
        markup: `![x](/public${textPath})`,
      })

      try {
        const uses = await createFileUseFinder(drizzleSetup.db)([
          imagePath,
          textPath,
        ])

        expect(uses.get(imagePath)).toEqual({ usedBy: 'markup', link: null })
        expect(uses.get(textPath)).toEqual({ usedBy: 'markup', link: null })
      } finally {
        await panels.remove(panel.id)
      }
    })

    it('should name where a large file is used', async () => {
      const unique = randomUUID()
      const imagePath = `/images/${unique}-image.png`
      const downloadPath = `/files/${unique}-download.bin`
      const logoPath = `/images/${unique}-logo.png`
      const markupPath = `/images/${unique}-markup.png`
      const orphanPath = `/files/${unique}-orphan.bin`
      const image = await files.seedEntry({ filePath: imagePath })
      const file = await files.seedEntry({ filePath: downloadPath })
      const logo = await files.seedEntry({ filePath: logoPath })
      await files.seedEntry({ filePath: markupPath })
      await files.seedEntry({ filePath: orphanPath })
      const download = await downloads.seedEntry({
        fileId: file.id,
        imageId: image.id,
      })
      const sponsor = await sponsors.seedEntry({ logoId: logo.id })
      const page = await markup.seedEntry({
        content: `![x](/public${markupPath})`,
      })

      try {
        const uses = await createFileUseFinder(drizzleSetup.db)([
          downloadPath,
          imagePath,
          logoPath,
          markupPath,
          orphanPath,
        ])

        expect(uses.get(downloadPath)).toEqual({
          usedBy: 'download',
          link: '/general/downloads',
        })
        expect(uses.get(imagePath)?.usedBy).toBe('download')
        expect(uses.get(logoPath)).toEqual({
          usedBy: 'sponsorLogo',
          link: '/admin/sponsors',
        })
        expect(uses.get(markupPath)).toEqual({ usedBy: 'markup', link: null })
        expect(uses.get(orphanPath)).toEqual({ usedBy: 'unused', link: null })
      } finally {
        await downloads.deleteEntry(download.id)
        await sponsors.deleteEntry(sponsor.id)
        await markup.deleteEntry(page.id)
      }
    })
  })
})
