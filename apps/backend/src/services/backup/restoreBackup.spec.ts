import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as tar from 'tar'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import { importDatabase, toDatabaseConnection } from './databaseClient'
import { restoreBackup } from './restoreBackup'

vi.mock('./databaseClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./databaseClient')>()),
  importDatabase: vi.fn(),
}))

let directory: string
let uploadDir: string
let archivePath: string

const manifest = (version = '1.4.0') =>
  JSON.stringify({
    format: 1,
    version,
    createdAt: '2026-12-08T14:30:00.000Z',
  })

const buildArchive = async (files: Record<string, string>) => {
  const source = path.join(directory, 'source')
  await fs.promises.rm(source, { recursive: true, force: true })
  for (const [name, content] of Object.entries(files)) {
    const filePath = path.join(source, name)
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
    await fs.promises.writeFile(filePath, content)
  }
  await tar.c({ gzip: true, file: archivePath, cwd: source }, [
    ...new Set(Object.keys(files).map((name) => name.split('/')[0])),
  ])
}

const writeUpload = async (relativePath: string, content: string) => {
  const filePath = path.join(uploadDir, relativePath)
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
  await fs.promises.writeFile(filePath, content)
}

const listFiles = async (root: string): Promise<string[]> => {
  const entries = await fs.promises.readdir(root, {
    recursive: true,
    withFileTypes: true,
  })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(root, path.join(entry.parentPath, entry.name)),
    )
    .sort()
}

const options = () => ({
  connection: toDatabaseConnection(createTestConfig()),
  uploadDir,
  version: '1.4.0',
  archivePath,
})

const expectUnchanged = async () => {
  expect(await listFiles(uploadDir)).toEqual([
    '.incoming/current.bin',
    'old/a.txt',
  ])
  expect(
    fs.readdirSync(uploadDir).filter((name) => name.startsWith('.restore-')),
  ).toEqual([])
}

beforeEach(async () => {
  directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'restore-spec-'))
  uploadDir = path.join(directory, 'uploads-target')
  archivePath = path.join(directory, 'backup.tar.gz')
  await writeUpload('old/a.txt', 'old')
  await writeUpload('.incoming/current.bin', 'request')
  vi.mocked(importDatabase).mockReset()
  vi.mocked(importDatabase).mockResolvedValue(undefined)
})

afterEach(async () => {
  await fs.promises.rm(directory, { recursive: true, force: true })
})

describe('restoreBackup', () => {
  it('imports the dump and swaps the uploads, keeping .incoming', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'CREATE TABLE `users`;',
      'uploads/new/b.txt': 'new',
      'uploads/c.txt': 'c',
    })
    let importedSql = ''
    vi.mocked(importDatabase).mockImplementation(async (_connection, sql) => {
      importedSql = await fs.promises.readFile(sql, 'utf8')
    })

    const result = await restoreBackup(options())

    expect(result).toEqual({
      format: 1,
      version: '1.4.0',
      createdAt: '2026-12-08T14:30:00.000Z',
    })
    expect(importedSql).toBe('CREATE TABLE `users`;')
    expect(await listFiles(uploadDir)).toEqual([
      '.incoming/current.bin',
      'c.txt',
      'new/b.txt',
    ])
    expect(
      fs.readdirSync(uploadDir).filter((name) => name.startsWith('.restore-')),
    ).toEqual([])
  })

  it('empties the uploads when the archive has no uploads entry', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'CREATE TABLE `users`;',
    })

    await restoreBackup(options())

    expect(await listFiles(uploadDir)).toEqual(['.incoming/current.bin'])
  })

  it('creates the upload dir when it does not exist yet', async () => {
    await fs.promises.rm(uploadDir, { recursive: true })
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })

    await restoreBackup(options())

    expect(await listFiles(uploadDir)).toEqual(['c.txt'])
  })

  it.each([
    ['manifest.json', { 'lanloft.sql': 'x', 'uploads/c.txt': 'c' }],
    ['lanloft.sql', { 'manifest.json': manifest(), 'uploads/c.txt': 'c' }],
  ])('refuses an archive without %s', async (_name, files) => {
    await buildArchive(files)

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'backupInvalid',
    })

    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })

  it('refuses a file of random bytes', async () => {
    await fs.promises.writeFile(
      archivePath,
      Buffer.from('not an archive'.repeat(100)),
    )

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'backupInvalid',
    })

    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })

  it('refuses a backup of a newer version', async () => {
    await buildArchive({
      'manifest.json': manifest('1.5.0'),
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'backupTooNew',
    })

    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })

  it('passes an import failure through and leaves the uploads alone', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })
    vi.mocked(importDatabase).mockRejectedValue(new Error('import failed'))

    await expect(restoreBackup(options())).rejects.toThrow('import failed')

    await expectUnchanged()
  })
})
