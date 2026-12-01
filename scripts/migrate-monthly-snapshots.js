const { loadEnvConfig } = require('@next/env');
const { Client } = require('pg');

loadEnvConfig(process.cwd());

async function run() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured');
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    await client.query(`
      CREATE TABLE IF NOT EXISTS schedule_snapshots (
        month_key VARCHAR(7) PRIMARY KEY,
        snapshot_data JSONB NOT NULL,
        frozen_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        frozen_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT schedule_snapshots_month_key_check
          CHECK (month_key ~ '^\\d{4}-(0[1-9]|1[0-2])$')
      )
    `);
    console.log('Monthly schedule snapshot migration completed.');
  } finally {
    await client.end();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
