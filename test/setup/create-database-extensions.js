const { Client } = require("pg");

/**
 * Creates the PostgreSQL extensions once, before the Jest workers start.
 * CREATE EXTENSION IF NOT EXISTS is not safe when run concurrently, so the
 * specs must not depend on creating it themselves. Does nothing without
 * TEST_DATABASE_URL, when the PostgreSQL specs are skipped.
 */
module.exports = async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) return;

  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(
      'CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA public',
    );
  } finally {
    await client.end();
  }
};
