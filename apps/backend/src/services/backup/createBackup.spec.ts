import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as tar from 'tar'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import { createBackup } from './createBackup'
import { dumpDatabase, toDatabaseConnection } from './databaseClient'

vi.mock('./databaseClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./databaseClient')>()),
  dumpDatabase: vi.fn(),
}))

const now = new Date('2026-12-08T14:30:00Z')
let directory: string
let uploadDir: string
let target: string

const write = async (relativePath: string, content: string) => {
  const filePath = path.join(uploadDir, relativePath)
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
  await fs.promises.writeFile(filePath, content)
}

const listArchive = async () => {
  const names: string[] = []
  await tar.t({
    file: target,
    onReadEntry: (entry) => {
      names.push(entry.path)
    },
  })
  return names
}

const stagingDirectories = () =>
  fs
    .readdirSync(os.tmpdir())
    .filter((name) => name.startsWith('lanloft-backup-'))

beforeEach(async () => {
  directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'backup-spec-'))
  uploadDir = path.join(directory, 'uploads-source')
  target = path.join(directory, 'backup.tar.gz')
  vi.mocked(dumpDatabase).mockImplementation(async (_connection, filePath) => {
    await fs.promises.writeFile(filePath, 'CREATE TABLE `users`;')
  })
})

afterEach(async () => {
  await fs.promises.rm(directory, { recursive: true, force: true })
})

const options = () => ({
  connection: toDatabaseConnection(createTestConfig()),
  uploadDir,
  version: '1.4.0',
  target,
  now,
})

describe('createBackup', () => {
  it('should archive the manifest, the dump and the uploads', async () => {
    await write('files/a.zip', 'zip')

    await createBackup(options())

    const names = await listArchive()
    expect(names).toContain('manifest.json')
    expect(names).toContain('lanloft.sql')
    expect(names).toContain('uploads/files/a.zip')
  })

  it('should write the format, the version and the time into the manifest', async () => {
    await write('files/a.zip', 'zip')
    await createBackup(options())

    const extractTo = path.join(directory, 'extracted')
    await fs.promises.mkdir(extractTo)
    await tar.x({ file: target, cwd: extractTo })

    const manifest = JSON.parse(
      await fs.promises.readFile(path.join(extractTo, 'manifest.json'), 'utf8'),
    ) as unknown
    expect(manifest).toEqual({
      format: 1,
      version: '1.4.0',
      createdAt: '2026-12-08T14:30:00.000Z',
    })
    expect(
      await fs.promises.readFile(path.join(extractTo, 'lanloft.sql'), 'utf8'),
    ).toBe('CREATE TABLE `users`;')
  })

  it('should leave out the incoming and restore folders of the uploads', async () => {
    await write('files/a.zip', 'zip')
    await write('.incoming/partial.bin', 'partial')
    await write('.restore-x/old.bin', 'old')

    await createBackup(options())

    const names = await listArchive()
    expect(names).toContain('uploads/files/a.zip')
    expect(names.filter((name) => name.includes('.incoming'))).toEqual([])
    expect(names.filter((name) => name.includes('.restore-'))).toEqual([])
  })

  it('should remove the temporary dump afterwards', async () => {
    await write('files/a.zip', 'zip')
    const before = stagingDirectories()

    await createBackup(options())

    expect(stagingDirectories()).toEqual(before)
  })

  it('should remove the temporary dump when the dump fails', async () => {
    await write('files/a.zip', 'zip')
    vi.mocked(dumpDatabase).mockRejectedValue(new Error('dump failed'))
    const before = stagingDirectories()

    await expect(createBackup(options())).rejects.toThrow('dump failed')

    expect(stagingDirectories()).toEqual(before)
  })

  it('should remove the cut archive when an upload cannot be read', async () => {
    await write('files/a.zip', 'zip')
    await fs.promises.chmod(path.join(uploadDir, 'files/a.zip'), 0o000)

    await expect(createBackup(options())).rejects.toThrow()

    expect(fs.existsSync(target)).toBe(false)
  })

  it('should archive an empty uploads folder when there were no uploads yet', async () => {
    await createBackup(options())

    expect(await listArchive()).toContain('uploads/')
  })
})
