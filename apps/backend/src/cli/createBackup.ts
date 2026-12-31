import mysql from 'mysql2/promise'
import { runCreateBackup } from './runCreateBackup'
import loadConfig from './loadConfig'

// Usage: node -r esbuild-register src/cli/createBackup.ts <target.tar.gz>
const run = async () => {
  const target = process.argv[2]
  if (!target) {
    console.error('Usage: createBackup <target.tar.gz>')
    process.exitCode = 1
    return
  }
  const config = await loadConfig()
  // the command line has no fastify and so no pool, a single connection answers the size of the database
  const connection = await mysql.createConnection({
    database: config.APP_MYSQL_DATABASE,
    host: config.APP_MYSQL_HOST,
    user: config.APP_MYSQL_USER,
    password: config.APP_MYSQL_PASSWORD,
    port: config.APP_MYSQL_PORT,
  })
  try {
    process.exitCode = await runCreateBackup(target, {
      config,
      query: async (statement) => {
        const [rows] = await connection.query(statement)
        return Array.isArray(rows) ? rows : []
      },
    })
  } finally {
    await connection.end()
  }
}

run().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
