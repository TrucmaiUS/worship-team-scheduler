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
    await client.query('BEGIN');
    await client.query('ALTER TABLE services ADD COLUMN IF NOT EXISTS notes TEXT');
    await client.query('ALTER TABLE registrations ADD COLUMN IF NOT EXISTS guest_name TEXT');
    await client.query('ALTER TABLE registrations ALTER COLUMN user_id DROP NOT NULL');
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'registrations_member_identity_check'
            AND conrelid = 'registrations'::regclass
        ) THEN
          ALTER TABLE registrations
          ADD CONSTRAINT registrations_member_identity_check
          CHECK (
            (user_id IS NOT NULL AND guest_name IS NULL)
            OR (user_id IS NULL AND NULLIF(BTRIM(guest_name), '') IS NOT NULL)
          );
        END IF;
      END $$;
    `);
    await client.query('COMMIT');
    console.log('Admin feature migration completed.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
