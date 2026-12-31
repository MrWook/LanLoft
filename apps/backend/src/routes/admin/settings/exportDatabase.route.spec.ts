import fs from 'node:fs'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import exportDatabaseRoute from './exportDatabase.route'

const spawnMock = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn: spawnMock }))

// A fake mysqldump process that prints `output` and exits with `exitCode`
const mockMysqldump = (output: string, exitCode = 0, stderr = '') => {
  spawnMock.mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
    })
    setImmediate(() => {
      child.stderr.end(stderr)
      child.stdout.end(output)
      child.stdout.on('end', () => child.emit('close', exitCode))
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
  const mkdtempSpy = vi.spyOn(fs, 'mkdtempSync')
  return () => mkdtempSpy.mock.results[0].value as string
}

describe('GET /admin/settings/export-database', () => {
  it('should send the dump and delete it afterwards', async () => {
    mockMysqldump('CREATE TABLE `users`;')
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
    mockMysqldump('')
    const app = await setupApp()

    await app.inject({ method: 'GET', url: '/export-database' })

    const [command, args, options] = spawnMock.mock.calls[0]
    expect(command).toBe('mysqldump')
    expect(args).toEqual([
      '--column-statistics=0',
      '--user=test',
      '--host=127.0.0.1',
      '--port=3306',
      'test',
    ])
    expect(args.join(' ')).not.toContain('--password')
    expect(options.env.MYSQL_PWD).toBe('test')
  })

  it('should answer with a generic error and delete the dump when mysqldump fails', async () => {
    mockMysqldump('partial', 2, 'Access denied for user')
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
})
