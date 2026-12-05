import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import {
  AuthError,
  hashPassword,
  normalizeEmail,
  publicUser,
  requireAdmin,
  ROLES,
  validatePassword,
} from '@/lib/auth'

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function authErrorResponse(error) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  console.error('Error in users route:', error)
  return NextResponse.json(
    { error: 'No se pudo completar la operación.' },
    { status: 500 }
  )
}

// GET /api/users - List users (admin only)
export async function GET() {
  try {
    await requireAdmin()
    const result = await query(
      `SELECT id, name, email, role, active, created_at
       FROM users
       ORDER BY created_at ASC, id ASC`
    )
    return NextResponse.json({ users: result.rows.map(publicUser) })
  } catch (error) {
    return authErrorResponse(error)
  }
}

// POST /api/users - Create a user (admin only)
export async function POST(request) {
  try {
    await requireAdmin()
    const body = await request.json()
    const name = String(body.name || '').trim()
    const email = normalizeEmail(body.email)
    const password = String(body.password || '')
    const role = String(body.role || 'employee')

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
    if (!ROLES.includes(role)) {
      return NextResponse.json(
        { error: 'El rol debe ser "admin" o "employee".' },
        { status: 400 }
      )
    }

    const passwordHash = await hashPassword(password)
    const result = await query(
      `INSERT INTO users (name, email, password_hash, role, active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, name, email, role, active, created_at`,
      [name, email, passwordHash, role]
    )

    return NextResponse.json({
      success: true,
      user: publicUser(result.rows[0]),
    })
  } catch (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Ya existe un usuario con ese correo.' },
        { status: 409 }
      )
    }
    return authErrorResponse(error)
  }
}
