import 'dotenv/config' // make sure to install dotenv package
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'mysql',
  out: './src/db/migrations',
  // the specs next to the tables import vitest, which drizzle-kit would load as a schema file
  schema: './src/db/schema/**/!(*.spec).ts',
  dbCredentials: {
    database: process.env.APP_MYSQL_DATABASE,
    host: process.env.APP_MYSQL_HOST,
    user: process.env.APP_MYSQL_USER,
    password: process.env.APP_MYSQL_PASSWORD,
    port: parseInt(process.env.APP_MYSQL_PORT, 10),
  },
  // Print all statements
  verbose: true,
  // Always ask for confirmation
  strict: true,
})
