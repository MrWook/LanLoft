import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { exportDatabasePayloadSchema } from '@repo/shared/src/api/admin/settings/exportDatabase.schema'
import type { Config } from '../../../fastify/plugins/env'

// MariaDB's dump tool, which the image installs, and MySQL's mysqldump as a fallback where only that one is installed
// (e.g. a development machine). The latter needs --column-statistics=0 against MariaDB, the former doesn't know it.
const dumpCommands = [
  { command: 'mariadb-dump', flags: [] },
  { command: 'mysqldump', flags: ['--column-statistics=0'] },
]

// Runs the dump tool without a shell and hands the password over via MYSQL_PWD,
// so it shows up neither in a shell command nor in the process list
const runDump = async (
  { command, flags }: (typeof dumpCommands)[number],
  config: Config,
  filePath: string,
) => {
  const child = spawn(
    command,
    [
      ...flags,
      // A consistent snapshot of the InnoDB tables instead of the --lock-tables of --opt, so orders, votes and check-ins
      // don't wait for the dump, and the database user needs no LOCK TABLES privilege.
      '--single-transaction',
      '--skip-lock-tables',
      `--user=${config.APP_MYSQL_USER}`,
      `--host=${config.APP_MYSQL_HOST}`,
      `--port=${config.APP_MYSQL_PORT.toString()}`,
      config.APP_MYSQL_DATABASE,
    ],
    { env: { ...process.env, MYSQL_PWD: config.APP_MYSQL_PASSWORD } },
  )
  let stderr = ''
  child.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  const exited = new Promise<void>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`${command} exited with code ${code}: ${stderr}`))
      }
    })
  })

  // Both settle before an error is thrown: the caller removes the dump directory on an error, and a dump file that opens
  // only then (the tool can exit first under load) would be created inside the directory while it is being removed.
  const [exit, written] = await Promise.allSettled([
    exited,
    pipeline(child.stdout, fs.createWriteStream(filePath)),
  ])
  // The exit's error comes first, as it tells a missing command apart.
  for (const result of [exit, written]) {
    if (result.status === 'rejected') {
      throw result.reason
    }
  }
}

const isMissingCommand = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === 'ENOENT'

const dumpDatabase = async (config: Config, filePath: string) => {
  const [preferred, fallback] = dumpCommands
  try {
    await runDump(preferred, config, filePath)
  } catch (error) {
    if (!isMissingCommand(error)) {
      throw error
    }
    await runDump(fallback, config, filePath)
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Export database',
    tags: ['settings'],
    response: {
      200: exportDatabasePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/export-database',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsExportDatabase',
        // A read, but the dump holds every table, so who took it belongs in the log.
        audit: true,
      },
    },
    async (request, reply) => {
      // The async calls keep the event loop free, which the recursive removal of a large dump would block the longest
      const dumpDirectory = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'lanloft-dump-'),
      )
      const removeDump = async () => {
        await fs.promises.rm(dumpDirectory, { recursive: true, force: true })
      }
      const filePath = path.join(dumpDirectory, 'dump.sql')

      try {
        await dumpDatabase(fastify.config, filePath)
      } catch (error) {
        await removeDump()
        throw error
      }

      const dumpStream = fs.createReadStream(filePath)
      // The response is already sent by then, so nobody waits for the removal and a failure only gets logged
      dumpStream.on('close', () => {
        removeDump().catch((error: unknown) => {
          request.log.error({ err: error }, 'Removing the database dump failed')
        })
      })
      return reply
        .type('application/sql')
        .header('content-disposition', 'attachment; filename="dump.sql"')
        .send(dumpStream)
    },
  )
}

export default routes
