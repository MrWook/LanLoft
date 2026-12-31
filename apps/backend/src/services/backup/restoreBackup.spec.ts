import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as tar from 'tar'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import {
  getSessionEpoch,
  setSessionEpoch,
} from '../../fastify/plugins/authenticate/sessionEpoch'
import {
  DatabaseReplaceError,
  importDatabase,
  toDatabaseConnection,
} from './databaseClient'
import {
  MANIFEST_MAX_BYTES,
  RestoreIncompleteError,
  restoreBackup,
} from './restoreBackup'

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
  setSessionEpoch(null)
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

  it('keeps the snapshot of a running backup and takes none from the archive', async () => {
    await writeUpload('.backup-running/old/a.txt', 'old')
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'CREATE TABLE `users`;',
      'uploads/c.txt': 'c',
      'uploads/.backup-archived/c.txt': 'c',
    })

    await restoreBackup(options())

    expect(await listFiles(uploadDir)).toEqual([
      '.backup-running/old/a.txt',
      '.incoming/current.bin',
      'c.txt',
    ])
  })

  // Backups made before the tournament templates have no such table, so the restore imports the dump as it is and
  // the migrations of the next start create the table
  it('restores a backup without templates', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'CREATE TABLE `tournaments`;',
    })
    let importedSql = ''
    vi.mocked(importDatabase).mockImplementation(async (_connection, sql) => {
      importedSql = await fs.promises.readFile(sql, 'utf8')
    })

    const result = await restoreBackup(options())

    expect(result.version).toBe('1.4.0')
    expect(importedSql).toBe('CREATE TABLE `tournaments`;')
    expect(importedSql).not.toContain('tournamentTemplates')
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

  it('refuses a manifest larger than 1 MiB without reading it', async () => {
    const readFile = vi.spyOn(fs.promises, 'readFile')
    await buildArchive({
      'manifest.json': manifest() + ' '.repeat(MANIFEST_MAX_BYTES),
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'backupInvalid',
    })

    expect(
      readFile.mock.calls.some(
        ([file]) => typeof file === 'string' && file.endsWith('manifest.json'),
      ),
    ).toBe(false)
    readFile.mockRestore()
    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })

  it('refuses a manifest that is no JSON', async () => {
    await buildArchive({
      'manifest.json': '{"format": 1,',
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })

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

  it('passes a plain import failure through, as the tables were not dropped yet', async () => {
    await buildArchive({ 'manifest.json': manifest(), 'lanloft.sql': 'x' })
    vi.mocked(importDatabase).mockRejectedValue(new Error('no tables listed'))

    const restore = restoreBackup(options())

    await expect(restore).rejects.toThrow('no tables listed')
    await expect(restore).rejects.not.toBeInstanceOf(RestoreIncompleteError)
  })

  it('reports an import that failed after the drop as incomplete', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'x',
      'uploads/c.txt': 'c',
    })
    vi.mocked(importDatabase).mockRejectedValue(
      new DatabaseReplaceError(new Error('ERROR 1064 syntax')),
    )

    const restore = restoreBackup(options())

    await expect(restore).rejects.toBeInstanceOf(RestoreIncompleteError)
    await expect(restore).rejects.toThrow('ERROR 1064 syntax')
    // The sessions stay as they were, the process ends anyway and loads the epoch from the database again
    expect(getSessionEpoch()).toBeNull()
  })

  it('writes a fresh session epoch with the import and takes it over', async () => {
    await buildArchive({ 'manifest.json': manifest(), 'lanloft.sql': 'x' })
    setSessionEpoch('before-the-restore')

    await restoreBackup(options())

    const epoch = getSessionEpoch()
    expect(epoch).toMatch(/^[0-9a-f]{32}$/)
    expect(importDatabase).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(String),
      { sessionEpoch: epoch },
    )
  })

  it('skips a symbolic link in the archive', async () => {
    const source = path.join(directory, 'source')
    await fs.promises.mkdir(path.join(source, 'uploads'), { recursive: true })
    await fs.promises.writeFile(path.join(source, 'manifest.json'), manifest())
    await fs.promises.writeFile(path.join(source, 'lanloft.sql'), 'x')
    await fs.promises.writeFile(path.join(source, 'uploads/c.txt'), 'c')
    await fs.promises.symlink('/etc/passwd', path.join(source, 'uploads/link'))
    await tar.c({ gzip: true, file: archivePath, cwd: source }, [
      'manifest.json',
      'lanloft.sql',
      'uploads',
    ])

    await restoreBackup(options())

    expect(fs.readdirSync(uploadDir).sort()).toEqual(['.incoming', 'c.txt'])
  })

  it('refuses an archive that was cut off', async () => {
    await buildArchive({
      'manifest.json': manifest(),
      'lanloft.sql': 'x'.repeat(100_000),
    })
    const archive = await fs.promises.readFile(archivePath)
    await fs.promises.writeFile(
      archivePath,
      archive.subarray(0, archive.length / 2),
    )

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'backupInvalid',
    })

    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })

  it('passes an error that is no fault of the file through', async () => {
    await fs.promises.rm(archivePath, { force: true })

    await expect(restoreBackup(options())).rejects.toMatchObject({
      code: 'ENOENT',
    })

    expect(importDatabase).not.toHaveBeenCalled()
    await expectUnchanged()
  })
})
