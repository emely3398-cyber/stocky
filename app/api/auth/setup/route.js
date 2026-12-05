import { NextResponse } from 'next/server'
import { getClient } from '@/lib/db'
import {
  createSession,
  hashPassword,
  normalizeEmail,
  publicUser,
  validatePassword,
} from '@/lib/auth'

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// Creates the first administrator. This endpoint stops working as soon as a
// user exists, so it cannot be used to take over an existing installation.
export async function POST(request) {
  const client = await getClient()

  try {
    const body = await request.json()
    const name = String(body.name || '').trim()
    const email = normalizeEmail(body.email)
    const password = String(body.password || '')

    if (!name || name.length > 120) {
      return NextResponse.json(
        { error: 'Escribe un nombre válido (máximo 120 caracteres).' },
        { status: 400 }
      )
    }
    if (!validEmail(email) || email.length > 255) {
      return NextResponse.json(
        { error: 'Escribe un correo electrónico válido.' },
        { status: 400 }
      )
    }
    const passwordError = validatePassword(password)
    if (passwordError) {
      return NextResponse.json({ error: passwordError }, { status: 400 })
    }

    const passwordHash = await hashPassword(password)

    await client.query('BEGIN')
    await client.query("SELECT pg_advisory_xact_lock(hashtext('stockly_initial_admin'))")

    const existing = await client.query('SELECT COUNT(*)::int AS count FROM users')
    if (Number(existing.rows[0].count) > 0) {
      await client.query('ROLLBACK')
      return NextResponse.json(
        { error: 'La configuración inicial ya fue completada.' },
        { status: 403 }
      )
    }

    const result = await client.query(
      `INSERT INTO users (name, email, password_hash, role, active)
       VALUES ($1, $2, $3, 'admin', true)
       RETURNING id, name, email, role, active, created_at`,
      [name, email, passwordHash]
    )

    await client.query('COMMIT')
    await createSession(result.rows[0].id)

    return NextResponse.json({
      success: true,
      user: publicUser(result.rows[0]),
    })
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {}
    console.error('Error creating initial admin:', error)
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Ya existe un usuario con ese correo.' },
        { status: 409 }
      )
    }
    return NextResponse.json(
      { error: 'No se pudo crear el administrador inicial.' },
      { status: 500 }
    )
  } finally {
    client.release()
  }
}
