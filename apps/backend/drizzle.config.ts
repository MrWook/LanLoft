// eslint-disable-next-line import/no-extraneous-dependencies
import 'dotenv/config' // make sure to install dotenv package
// eslint-disable-next-line import/no-extraneous-dependencies
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'mysql',
  out: './src/db/.drizzle',
  schema: './src/db/schema/**/*',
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
