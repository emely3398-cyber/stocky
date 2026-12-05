import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import {
  createSession,
  normalizeEmail,
  publicUser,
  verifyPassword,
} from '@/lib/auth'

// A valid bcrypt hash used only to keep the response time similar when the
// email does not exist, reducing user-enumeration timing signals.
const DUMMY_HASH = '$2b$12$jvgz5NVnxcGi2Vqh3QgRLOOdLcmeVc2fEqXeq62bdm0nzTorlntv2'

export async function POST(request) {
  try {
    const body = await request.json()
    const email = normalizeEmail(body.email)
    const password = String(body.password || '')

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Correo y contraseña son obligatorios.' },
        { status: 400 }
      )
    }

    const result = await query(
      'SELECT id, name, email, password_hash, role, active FROM users WHERE lower(email) = lower($1) LIMIT 1',
      [email]
    )
    const user = result.rows[0]

    if (!user) {
      await verifyPassword(password, DUMMY_HASH)
      return NextResponse.json(
        { error: 'Correo o contraseña incorrectos.' },
        { status: 401 }
      )
    }

    const passwordMatches = await verifyPassword(password, user.password_hash)
    if (!passwordMatches || !user.active) {
      return NextResponse.json(
        { error: 'Correo o contraseña incorrectos.' },
        { status: 401 }
      )
    }

    await createSession(user.id)

    return NextResponse.json({
      success: true,
      user: publicUser(user),
    })
  } catch (error) {
    console.error('Error logging in:', error)
    return NextResponse.json(
      { error: 'No se pudo iniciar sesión.' },
      { status: 500 }
    )
  }
}
