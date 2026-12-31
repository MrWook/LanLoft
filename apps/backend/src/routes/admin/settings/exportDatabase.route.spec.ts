import fs from 'node:fs'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import exportDatabaseRoute from './exportDatabase.route'

const spawnMock = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn: spawnMock }))

const createChild = () =>
  Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  })

// A fake dump process that prints `output` and exits with `exitCode`
const mockDump = (output: string, exitCode = 0, stderr = '') => {
  spawnMock.mockImplementation(() => {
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

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.register(exportDatabaseRoute)
  return app
}

// Captures the temporary dump directory the route creates
const spyOnDumpDirectory = () => {
  const mkdtempSpy = vi.spyOn(fs.promises, 'mkdtemp')
  return () => mkdtempSpy.mock.settledResults[0].value as string
}

describe('GET /admin/settings/export-database', () => {
  it('should be audited although it only reads', async () => {
    const configs: unknown[] = []
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(exportDatabaseRoute)

    // Fastify adds a HEAD route to the GET one, so there are two
    expect(configs).not.toHaveLength(0)
    for (const config of configs) {
      expect(config).toMatchObject({
        name: 'settingsExportDatabase',
        audit: true,
      })
    }
  })

  it('should send the dump and delete it afterwards', async () => {
    mockDump('CREATE TABLE `users`;')
    const getDumpDirectory = spyOnDumpDirectory()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('CREATE TABLE `users`;')
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="dump.sql"',
    )
    await vi.waitFor(() => {
      expect(fs.existsSync(getDumpDirectory())).toBe(false)
    })
  })

  it('should pass the password via environment instead of the arguments', async () => {
    mockDump('')
    const app = await setupApp()

    await app.inject({ method: 'GET', url: '/export-database' })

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

  it('should fall back to mysqldump when mariadb-dump is not installed', async () => {
    mockDump('CREATE TABLE `users`;')
    mockMissingCommandOnce()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('CREATE TABLE `users`;')
    const [command, args] = spawnMock.mock.calls[1]
    expect(command).toBe('mysqldump')
    expect(args[0]).toBe('--column-statistics=0')
  })

  it('should answer with a generic error and delete the dump when the dump fails', async () => {
    mockDump('partial', 2, 'Access denied for user')
    const getDumpDirectory = spyOnDumpDirectory()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(500)
    expect(response.body).not.toContain('Access denied')
    expect(fs.existsSync(getDumpDirectory())).toBe(false)
  })

  // Under load the dump file opens only after the dump tool has exited. Removing the directory meanwhile races with
  // that open, which could recreate the file and leave the directory behind.
  it('should delete a failed dump only once its file is written', async () => {
    mockDump('partial', 2, 'Access denied for user')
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
    const writtenAtRemoval: boolean[] = []
    const getDumpDirectory = spyOnDumpDirectory()
    const removeForReal = fs.promises.rm
    vi.spyOn(fs.promises, 'rm').mockImplementation(async (target, options) => {
      // An earlier test's dump stream may still close and remove its own directory.
      if (target === getDumpDirectory()) {
        writtenAtRemoval.push(isWritten)
      }
      await removeForReal(target, options)
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(500)
    expect(writtenAtRemoval).toEqual([true])
  })
})
