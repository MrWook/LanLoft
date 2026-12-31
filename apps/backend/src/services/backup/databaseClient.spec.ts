import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import {
  DatabaseReplaceError,
  dumpDatabase,
  importDatabase,
  toDatabaseConnection,
} from './databaseClient'

// The fake child it returns has only the streams and events databaseClient uses
const spawnMock = vi.hoisted(() =>
  vi.fn<
    (
      command: string,
      args: string[],
      options: { env: NodeJS.ProcessEnv },
    ) => unknown
  >(),
)
vi.mock('node:child_process', () => ({ spawn: spawnMock }))

const connection = toDatabaseConnection(createTestConfig())

const createChild = () =>
  Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    stdin: new PassThrough(),
  })

// A fake process that prints `output` and exits with `exitCode`
const mockProcess = (output: string, exitCode = 0, stderr = '') => {
  spawnMock.mockImplementationOnce(() => {
    const child = createChild()
    setImmediate(() => {
      child.stderr.end(stderr)
      child.stdout.end(output)
      child.stdout.on('end', () => child.emit('close', exitCode))
    })
    return child
  })
}

// The first spawn fails like a command that isn't installed, as spawn reports it
const mockMissingCommandOnce = () => {
  spawnMock.mockImplementationOnce(() => {
    const child = createChild()
    setImmediate(() => {
      child.emit(
        'error',
        Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }),
      )
      child.stdout.end()
      child.stderr.end()
      child.emit('close', -2)
    })
    return child
  })
}

// A fake client that collects its stdin and exits once the stdin ended
const mockSession = (exitCode = 0, stderr = '') => {
  const session = { stdin: '' }
  spawnMock.mockImplementationOnce(() => {
    const child = createChild()
    child.stdin.on('data', (chunk: Buffer) => {
      session.stdin += chunk.toString()
    })
    child.stdin.on('end', () => {
      child.stderr.end(stderr)
      child.stdout.end()
      setImmediate(() => child.emit('close', exitCode))
    })
    return child
  })
  return session
}

let directory: string

beforeEach(async () => {
  spawnMock.mockReset()
  directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'db-client-'))
})

afterEach(async () => {
  vi.restoreAllMocks()
  await fs.promises.rm(directory, { recursive: true, force: true })
})

describe('dumpDatabase', () => {
  it('should write the dump to the file', async () => {
    mockProcess('CREATE TABLE `users`;')
    const filePath = path.join(directory, 'dump.sql')

    await dumpDatabase(connection, filePath)

    expect(await fs.promises.readFile(filePath, 'utf8')).toBe(
      'CREATE TABLE `users`;',
    )
  })

  it('should pass the password via environment instead of the arguments', async () => {
    mockProcess('')

    await dumpDatabase(connection, path.join(directory, 'dump.sql'))

    const [command, args, options] = spawnMock.mock.calls[0]
    expect(command).toBe('mariadb-dump')
    expect(args).toEqual([
      '--single-transaction',
      '--skip-lock-tables',
      '--user=test',
      '--host=127.0.0.1',
      '--port=3306',
      'test',
    ])
    expect(args.join(' ')).not.toContain('--password')
    expect(options.env.MYSQL_PWD).toBe('test')
  })

  // The dump names no table, so a table added later, like the tournament templates, is in every backup
  it('should dump every table, the tournament templates included', async () => {
    mockProcess('CREATE TABLE `tournamentTemplates`;')
    const filePath = path.join(directory, 'dump.sql')

    await dumpDatabase(connection, filePath)

    const [, args] = spawnMock.mock.calls[0]
    expect(args.filter((arg) => !arg.startsWith('--'))).toEqual(['test'])
    expect(args.join(' ')).not.toMatch(/ignore-table|--tables|--databases/)
    expect(await fs.promises.readFile(filePath, 'utf8')).toContain(
      'tournamentTemplates',
    )
  })

  it('should fall back to mysqldump when mariadb-dump is not installed', async () => {
    mockMissingCommandOnce()
    mockProcess('CREATE TABLE `users`;')
    const filePath = path.join(directory, 'dump.sql')

    await dumpDatabase(connection, filePath)

    expect(await fs.promises.readFile(filePath, 'utf8')).toBe(
      'CREATE TABLE `users`;',
    )
    const [command, args] = spawnMock.mock.calls[1]
    expect(command).toBe('mysqldump')
    expect(args[0]).toBe('--column-statistics=0')
  })

  it('should reject with the stderr when the dump fails', async () => {
    mockProcess('partial', 2, 'Access denied for user')

    await expect(
      dumpDatabase(connection, path.join(directory, 'dump.sql')),
    ).rejects.toThrow('Access denied for user')
  })

  // Under load the dump file opens only after the dump tool has exited. Rejecting meanwhile lets the caller remove the
  // directory, which would race with that open and could recreate the file inside it.
  it('should reject only once its file is written', async () => {
    mockProcess('partial', 2, 'Access denied for user')
    let isWritten = false
    vi.spyOn(fs, 'createWriteStream').mockImplementation(
      () =>
        new Writable({
          write: (_chunk, _encoding, callback) => {
            callback()
          },
          final: (callback) => {
            setTimeout(() => {
              isWritten = true
              callback()
            }, 20)
          },
        }) as unknown as fs.WriteStream,
    )

    await expect(
      dumpDatabase(connection, path.join(directory, 'dump.sql')),
    ).rejects.toThrow('Access denied')

    expect(isWritten).toBe(true)
  })
})

describe('importDatabase', () => {
  it('should drop the listed tables and then run the dump inside one session', async () => {
    mockProcess('users\nsettings\n')
    const session = mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(sqlPath, 'CREATE TABLE `users`;')

    await importDatabase(connection, sqlPath)

    const [listCommand, listArgs, listOptions] = spawnMock.mock.calls[0]
    expect(listCommand).toBe('mariadb')
    expect(listArgs).toContain('-N')
    expect(listArgs.join(' ')).toContain('information_schema.tables')
    expect(listArgs.join(' ')).toContain("table_type = 'BASE TABLE'")
    expect(listArgs.join(' ')).not.toContain('--password')
    expect(listOptions.env.MYSQL_PWD).toBe('test')
    expect(spawnMock.mock.calls[1][0]).toBe('mariadb')
    expect(session.stdin.startsWith('SET FOREIGN_KEY_CHECKS=0;')).toBe(true)
    expect(session.stdin).toContain('DROP TABLE IF EXISTS `users`, `settings`;')
    expect(session.stdin.indexOf('DROP TABLE')).toBeLessThan(
      session.stdin.indexOf('CREATE TABLE `users`;'),
    )
    expect(session.stdin.trimEnd().endsWith('SET FOREIGN_KEY_CHECKS=1;')).toBe(
      true,
    )
  })

  // A backup of an older version has no table of the templates, the migrations create it when the server starts again
  it('should drop the templates table too when the dump lacks it', async () => {
    mockProcess('users\ntournamentTemplates\n')
    const session = mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(sqlPath, 'CREATE TABLE `users`;')

    await importDatabase(connection, sqlPath)

    expect(session.stdin).toContain(
      'DROP TABLE IF EXISTS `users`, `tournamentTemplates`;',
    )
    expect(session.stdin).not.toContain('CREATE TABLE `tournamentTemplates`')
  })

  it('should fall back to mysql when mariadb is not installed', async () => {
    mockMissingCommandOnce()
    mockProcess('users\n')
    mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(sqlPath, 'SELECT 1;')

    await importDatabase(connection, sqlPath)

    expect(spawnMock.mock.calls[1][0]).toBe('mysql')
    expect(spawnMock.mock.calls[2][0]).toBe('mysql')
  })

  it('should reject with the stderr when the client exits with an error', async () => {
    mockProcess('users\n')
    mockSession(1, 'ERROR 1064 syntax')
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(sqlPath, 'broken')

    const result = importDatabase(connection, sqlPath)

    await expect(result).rejects.toThrow('ERROR 1064 syntax')
    await expect(result).rejects.toBeInstanceOf(DatabaseReplaceError)
  })

  it('should leave the database alone when the tables cannot be listed', async () => {
    mockProcess('', 1, 'Access denied for user')
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(sqlPath, 'SELECT 1;')

    const result = importDatabase(connection, sqlPath)

    await expect(result).rejects.toThrow('Access denied for user')
    await expect(result).rejects.not.toBeInstanceOf(DatabaseReplaceError)
    expect(spawnMock).toHaveBeenCalledTimes(1)
  })

  it('should write the session epoch after the dump, before the foreign keys are back on', async () => {
    mockProcess('users\n')
    const session = mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(
      sqlPath,
      "INSERT INTO `serverSecrets` VALUES ('sessionEpoch','old');",
    )

    await importDatabase(connection, sqlPath, { sessionEpoch: 'new-epoch' })

    const epochWrite =
      "INSERT INTO serverSecrets (name, value) VALUES ('sessionEpoch', 'new-epoch') ON DUPLICATE KEY UPDATE value = VALUES(value);"
    expect(session.stdin).toContain(epochWrite)
    expect(session.stdin.indexOf("'old'")).toBeLessThan(
      session.stdin.indexOf(epochWrite),
    )
    expect(session.stdin.indexOf(epochWrite)).toBeLessThan(
      session.stdin.indexOf('SET FOREIGN_KEY_CHECKS=1;'),
    )
  })

  it('should drop the low storage alert the backup carries', async () => {
    mockProcess('users\n')
    const session = mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(
      sqlPath,
      "INSERT INTO `serverSecrets` VALUES ('storageLowAlertedAt','2026-12-01');",
    )

    await importDatabase(connection, sqlPath, { sessionEpoch: 'new-epoch' })

    const alertDelete =
      "DELETE FROM serverSecrets WHERE name = 'storageLowAlertedAt';"
    expect(session.stdin.indexOf("'2026-12-01'")).toBeLessThan(
      session.stdin.indexOf(alertDelete),
    )
    expect(session.stdin.indexOf(alertDelete)).toBeLessThan(
      session.stdin.indexOf('SET FOREIGN_KEY_CHECKS=1;'),
    )
  })

  it('should drop the webhook deliveries the backup still had on their way, if it has the table', async () => {
    mockProcess('users\n')
    const session = mockSession()
    const sqlPath = path.join(directory, 'lanloft.sql')
    await fs.promises.writeFile(
      sqlPath,
      "INSERT INTO `webhookDeliveries` VALUES (1,1,'announcement','{}',0,0,'2026-12-01',NULL,'2026-12-01');",
    )

    await importDatabase(connection, sqlPath, { sessionEpoch: 'new-epoch' })

    const deliveriesDelete =
      "SET @lanloftPendingDeliveries = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'webhookDeliveries') > 0, 'DELETE FROM webhookDeliveries WHERE attempts < 4', 'DO 0');\nPREPARE lanloftPendingDeliveries FROM @lanloftPendingDeliveries;\nEXECUTE lanloftPendingDeliveries;\nDEALLOCATE PREPARE lanloftPendingDeliveries;"
    expect(session.stdin).toContain(deliveriesDelete)
    expect(session.stdin.indexOf("'announcement'")).toBeLessThan(
      session.stdin.indexOf(deliveriesDelete),
    )
    expect(session.stdin.indexOf(deliveriesDelete)).toBeLessThan(
      session.stdin.indexOf('SET FOREIGN_KEY_CHECKS=1;'),
    )
  })
})
