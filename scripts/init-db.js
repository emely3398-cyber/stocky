// Applies scripts/schema.sql to the configured PostgreSQL database.
// It only creates tables, indexes and views (IF NOT EXISTS / OR REPLACE),
// so it never drops tables or existing data.
//
// Run with: npm run db:init
// Uses the direct (unpooled) Neon URL for DDL when available.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL

const pool = connectionString
  ? new Pool({ connectionString, max: 1, connectionTimeoutMillis: 15_000 })
  : new Pool({
      user: process.env.DB_USER || 'postgres',
      host: process.env.DB_HOST || 'localhost',
      database: process.env.DB_NAME || 'stockly',
      password: process.env.DB_PASSWORD || 'password',
      port: Number(process.env.DB_PORT || 5432),
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
      max: 1,
      connectionTimeoutMillis: 15_000,
    })

async function initDb() {
  const client = await pool.connect()
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    await client.query(schema)

    const { rows } = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
    )
    console.log('Schema applied successfully.')
    console.log('Tables:', rows.map((r) => r.table_name).join(', '))
  } finally {
    client.release()
    await pool.end()
  }
}

initDb().catch((error) => {
  console.error('Could not initialize the database:', error.message)
  process.exitCode = 1
})
