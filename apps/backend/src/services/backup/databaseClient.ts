import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { pipeline } from 'node:stream/promises'
import type { Config } from '../../fastify/plugins/env'
import { SESSION_EPOCH_NAME } from '../../fastify/plugins/authenticate/sessionEpoch'
import { STORAGE_LOW_ALERTED_NAME } from '../../helper/StorageWatcher'
import { WEBHOOK_MAX_ATTEMPTS } from '../../db/repository/Webhooks'

export interface DatabaseConnection {
  user: string
  password: string
  host: string
  port: number
  database: string
}

export const toDatabaseConnection = (config: Config): DatabaseConnection => ({
  user: config.APP_MYSQL_USER,
  password: config.APP_MYSQL_PASSWORD,
  host: config.APP_MYSQL_HOST,
  port: config.APP_MYSQL_PORT,
  database: config.APP_MYSQL_DATABASE,
})

interface ClientCommand {
  command: string
  flags: string[]
}

// MariaDB's dump tool, which the image installs, and MySQL's mysqldump as a fallback where only that one is installed
// (e.g. a development machine). The latter needs --column-statistics=0 against MariaDB, the former doesn't know it.
const dumpCommands: ClientCommand[] = [
  { command: 'mariadb-dump', flags: [] },
  { command: 'mysqldump', flags: ['--column-statistics=0'] },
]

// The same pair for the command line client that reads a dump back in.
const importCommands: ClientCommand[] = [
  { command: 'mariadb', flags: [] },
  { command: 'mysql', flags: [] },
]

const connectionArguments = (connection: DatabaseConnection) => [
  `--user=${connection.user}`,
  `--host=${connection.host}`,
  `--port=${connection.port.toString()}`,
]

// Runs the tool without a shell and hands the password over via MYSQL_PWD,
// so it shows up neither in a shell command nor in the process list
const spawnClient = (
  { command, flags }: ClientCommand,
  connection: DatabaseConnection,
  args: string[],
) => {
  const child = spawn(command, [...flags, ...args], {
    env: { ...process.env, MYSQL_PWD: connection.password },
  })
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
  return { child, exited }
}

// The exit's error comes first, as it tells a missing command apart.
const throwFirstRejection = (results: PromiseSettledResult<unknown>[]) => {
  for (const result of results) {
    if (result.status === 'rejected') {
      throw result.reason
    }
  }
}

const isMissingCommand = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === 'ENOENT'

const runWithFallback = async <T>(
  commands: ClientCommand[],
  run: (command: ClientCommand) => Promise<T>,
): Promise<T> => {
  const [preferred, fallback] = commands
  try {
    return await run(preferred)
  } catch (error) {
    if (!isMissingCommand(error)) {
      throw error
    }
    return await run(fallback)
  }
}

const runDump = async (
  command: ClientCommand,
  connection: DatabaseConnection,
  filePath: string,
) => {
  const { child, exited } = spawnClient(command, connection, [
    // A consistent snapshot of the InnoDB tables instead of the --lock-tables of --opt, so orders, votes and check-ins
    // don't wait for the dump, and the database user needs no LOCK TABLES privilege.
    '--single-transaction',
    '--skip-lock-tables',
    ...connectionArguments(connection),
    connection.database,
  ])

  // Both settle before an error is thrown: the caller removes the dump directory on an error, and a dump file that opens
  // only then (the tool can exit first under load) would be created inside the directory while it is being removed.
  throwFirstRejection(
    await Promise.allSettled([
      exited,
      pipeline(child.stdout, fs.createWriteStream(filePath)),
    ]),
  )
}

export const dumpDatabase = async (
  connection: DatabaseConnection,
  filePath: string,
) => {
  await runWithFallback(dumpCommands, (command) =>
    runDump(command, connection, filePath),
  )
}

const listTables = async (
  command: ClientCommand,
  connection: DatabaseConnection,
) => {
  const { child, exited } = spawnClient(command, connection, [
    '-N',
    '-e',
    // Only the tables: a view is dropped with DROP VIEW, and a DROP TABLE that names one fails the whole import
    "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'",
    ...connectionArguments(connection),
    connection.database,
  ])
  let output = ''
  child.stdout.on('data', (chunk: Buffer) => {
    output += chunk.toString()
  })
  await exited
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
}

const quoteIdentifier = (name: string) => `\`${name.replaceAll('`', '``')}\``

const quoteString = (value: string) =>
  `'${value.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`

// The import session failed after it may have dropped the tables, so the database can be anything from the old one to
// a part of the new one. Only a new import of a whole dump repairs it.
export class DatabaseReplaceError extends Error {
  constructor(cause: unknown) {
    super(
      `The import of the dump failed after the tables were dropped: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    )
  }
}

export interface ImportOptions {
  // Written into serverSecrets inside the import session, after the dump, so it replaces the epoch the backup carries,
  // see sessionEpoch.ts. The low storage alert the backup may carry is dropped with it, as it was about the disk of the
  // backup's time, so the StorageWatcher of the restored server alerts again when this disk is low. So are the webhook
  // deliveries still on their way, whose announcements and results are days old by now; the failed ones stay for the
  // admins, as they would without a restore.
  sessionEpoch?: string
}

// A backup made before the webhooks has no such table, and the migrations create it only on the next start, so the
// delete runs as a prepared statement only when the dump created the table. Exported for the spec that runs it on MariaDB.
export const dropPendingWebhookDeliveries = (): string =>
  [
    `SET @lanloftPendingDeliveries = IF((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'webhookDeliveries') > 0, ${quoteString(`DELETE FROM webhookDeliveries WHERE attempts < ${String(WEBHOOK_MAX_ATTEMPTS)}`)}, 'DO 0');`,
    'PREPARE lanloftPendingDeliveries FROM @lanloftPendingDeliveries;',
    'EXECUTE lanloftPendingDeliveries;',
    'DEALLOCATE PREPARE lanloftPendingDeliveries;',
  ].join('\n')

const runImport = async (
  command: ClientCommand,
  connection: DatabaseConnection,
  tables: string[],
  sqlPath: string,
  { sessionEpoch }: ImportOptions,
) => {
  const { child, exited } = spawnClient(command, connection, [
    ...connectionArguments(connection),
    connection.database,
  ])
  // A client that exits early closes its stdin, which is reported through the exit instead.
  child.stdin.on('error', () => undefined)

  const feed = async () => {
    child.stdin.write('SET FOREIGN_KEY_CHECKS=0;\n')
    if (tables.length > 0) {
      child.stdin.write(
        `DROP TABLE IF EXISTS ${tables.map(quoteIdentifier).join(', ')};\n`,
      )
    }
    await pipeline(fs.createReadStream(sqlPath), child.stdin, { end: false })
    if (sessionEpoch !== undefined) {
      child.stdin.write(
        `\nINSERT INTO serverSecrets (name, value) VALUES (${quoteString(SESSION_EPOCH_NAME)}, ${quoteString(sessionEpoch)}) ON DUPLICATE KEY UPDATE value = VALUES(value);`,
      )
      child.stdin.write(
        `\nDELETE FROM serverSecrets WHERE name = ${quoteString(STORAGE_LOW_ALERTED_NAME)};`,
      )
      child.stdin.write(`\n${dropPendingWebhookDeliveries()}`)
    }
    child.stdin.end('\nSET FOREIGN_KEY_CHECKS=1;\n')
  }

  throwFirstRejection(await Promise.allSettled([exited, feed()]))
}

// Replaces the whole database: the tables that exist are dropped inside the same session that runs the dump, with the
// foreign keys off, so the order of the tables doesn't matter and a table the dump lacks doesn't survive.
export const importDatabase = async (
  connection: DatabaseConnection,
  sqlPath: string,
  options: ImportOptions = {},
) => {
  await runWithFallback(importCommands, async (command) => {
    // A failure up to here leaves the database as it was
    const tables = await listTables(command, connection)
    try {
      await runImport(command, connection, tables, sqlPath, options)
    } catch (error) {
      throw new DatabaseReplaceError(error)
    }
  })
}
