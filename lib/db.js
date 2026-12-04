// PostgreSQL connection module.
// Uses Neon's pooled connection string (DATABASE_URL) when available and
// falls back to discrete DB_* variables for local development.
import pg from 'pg'

const { Pool } = pg

const connectionString = process.env.DATABASE_URL

const basePoolOptions = {
  // Keep the pool small: serverless/route handlers open many short-lived
  // connections, and Neon already pools upstream.
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
}

const poolConfig = connectionString
  ? {
      ...basePoolOptions,
      connectionString,
    }
  : {
      ...basePoolOptions,
      user: process.env.DB_USER || 'postgres',
      host: process.env.DB_HOST || 'localhost',
      database: process.env.DB_NAME || 'stockly',
      password: process.env.DB_PASSWORD || 'password',
      port: Number(process.env.DB_PORT || 5432),
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    }

// Reuse a single pool across dev hot reloads and route module instances.
const globalForPg = globalThis
const pool = globalForPg.__stocklyPgPool ?? new Pool(poolConfig)
globalForPg.__stocklyPgPool = pool

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message)
})

// Test connection function
export async function testConnection() {
  try {
    const client = await pool.connect()
    const result = await client.query('SELECT NOW() AS now')
    client.release()
    console.log('Database connected successfully at', result.rows[0].now)
    return true
  } catch (error) {
    console.error('Database connection failed:', error.message)
    return false
  }
}

// Query helper function
export async function query(text, params = []) {
  const start = Date.now()
  try {
    const result = await pool.query(text, params)
    return result
  } catch (error) {
    console.error('Query failed:', { text: text.slice(0, 60), error: error.message })
    throw error
  } finally {
    const duration = Date.now() - start
    if (process.env.PG_LOG_QUERIES === 'true') {
      console.log('Query executed:', { duration, sql: text.slice(0, 60) })
    }
  }
}

// Get a client from the pool for transactions
export async function getClient() {
  return pool.connect()
}

// Close all connections
export async function closePool() {
  await pool.end()
}

export { pool }
