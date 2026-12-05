import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { cookies, headers } from 'next/headers'
import { query } from '@/lib/db'

export const SESSION_COOKIE = 'stockly_session'
export const SESSION_TTL_SECONDS = 60 * 60 * 8
export const BCRYPT_ROUNDS = 12
export const ROLES = ['admin', 'employee']

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message)
    this.name = 'AuthError'
    this.status = status
  }
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase()
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'La contraseña debe tener al menos 8 caracteres.'
  }
  // bcrypt only uses the first 72 bytes; reject longer input instead of
  // silently truncating it.
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'La contraseña es demasiado larga (máximo 72 bytes).'
  }
  return null
}

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

export async function verifyPassword(password, passwordHash) {
  if (!passwordHash) return false
  try {
    return await bcrypt.compare(password, passwordHash)
  } catch {
    // A malformed or legacy hash should behave like a wrong password instead
    // of crashing the login request.
    return false
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

async function cookieIsSecure() {
  const host = (await headers()).get('host') || ''
  const localHost = host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]')
  return process.env.NODE_ENV === 'production' && !localHost
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url')
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000)
  const userAgent = (await headers()).get('user-agent') || null

  await query('DELETE FROM sessions WHERE expires_at <= CURRENT_TIMESTAMP')
  await query(
    'INSERT INTO sessions (token_hash, user_id, expires_at, user_agent) VALUES ($1, $2, $3, $4)',
    [tokenHash, userId, expiresAt, userAgent]
  )

  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: await cookieIsSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    priority: 'high',
  })

  return token
}

export async function getSessionUser() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null

  const result = await query(
    `SELECT u.id, u.name, u.email, u.role, u.active, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.expires_at > CURRENT_TIMESTAMP
     LIMIT 1`,
    [hashToken(token)]
  )

  const row = result.rows[0]
  if (!row) return null

  if (!row.active) {
    await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
    return null
  }

  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
  }
}

export async function destroySession() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (token) {
    await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
  }
  store.delete(SESSION_COOKIE)
}

export async function countUsers() {
  const result = await query('SELECT COUNT(*)::int AS count FROM users')
  return Number(result.rows[0]?.count || 0)
}

export async function requireUser() {
  const user = await getSessionUser()
  if (!user) {
    throw new AuthError('No autenticado.', 401)
  }
  return user
}

export async function requireAdmin() {
  const user = await requireUser()
  if (user.role !== 'admin') {
    throw new AuthError('No tienes permisos para realizar esta acción.', 403)
  }
  return user
}

export function isAdmin(user) {
  return user?.role === 'admin'
}

export function publicUser(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    createdAt: row.created_at,
  }
}
