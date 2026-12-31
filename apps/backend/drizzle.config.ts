import 'dotenv/config' // make sure to install dotenv package
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'mysql',
  out: './src/db/migrations',
  schema: '../../packages/shared/src/db/schema/**/*',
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
