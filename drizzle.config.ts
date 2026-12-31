// eslint-disable-next-line import/no-extraneous-dependencies
import "dotenv/config"; // make sure to install dotenv package
// eslint-disable-next-line import/no-extraneous-dependencies
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: "mysql",
  out: "./src/drizzle",
  schema: "./src/db/drizzle/schema/",
  dbCredentials: {
    host: "127.0.0.1",
    port: 3309,
    user: "orga",
    password: "abced12345",
    database: "orga",
  },
  // Print all statements
  verbose: true,
  // Always ask for confirmation
  strict: true,
});
