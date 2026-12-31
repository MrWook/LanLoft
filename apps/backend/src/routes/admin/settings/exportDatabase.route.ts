import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { exportDatabasePayloadSchema } from '@repo/shared/src/api/admin/settings/exportDatabase.schema'
import type { Config } from '../../../fastify/plugins/env'

// Runs mysqldump without a shell and hands the password over via MYSQL_PWD,
// so it shows up neither in a shell command nor in the process list
const dumpDatabase = async (config: Config, filePath: string) => {
  const child = spawn(
    'mysqldump',
    [
      '--column-statistics=0',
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
        reject(new Error(`mysqldump exited with code ${code}: ${stderr}`))
      }
    })
  })

  await Promise.all([
    pipeline(child.stdout, fs.createWriteStream(filePath)),
    exited,
  ])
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
      config: { isPermissionNeeded: true, name: 'settingsExportDatabase' },
    },
    async (request, reply) => {
      const dumpDirectory = fs.mkdtempSync(
        path.join(os.tmpdir(), 'lanloft-dump-'),
      )
      const removeDump = () => {
        fs.rmSync(dumpDirectory, { recursive: true, force: true })
      }
      const filePath = path.join(dumpDirectory, 'dump.sql')

      try {
        await dumpDatabase(fastify.config, filePath)
      } catch (error) {
        removeDump()
        throw error
      }

      const dumpStream = fs.createReadStream(filePath)
      dumpStream.on('close', removeDump)
      return reply
        .type('application/sql')
        .header('content-disposition', 'attachment; filename="dump.sql"')
        .send(dumpStream)
    },
  )
}

export default routes
