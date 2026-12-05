import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import {
  AuthError,
  publicUser,
  requireAdmin,
  ROLES,
} from '@/lib/auth'

function authErrorResponse(error) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  console.error('Error updating user:', error)
  return NextResponse.json(
    { error: 'No se pudo actualizar el usuario.' },
    { status: 500 }
  )
}

// PATCH /api/users/:id - Change role or active status (admin only)
export async function PATCH(request, { params }) {
  try {
    const currentUser = await requireAdmin()
    const { id } = await params
    const userId = Number(id)

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: 'Usuario inválido.' }, { status: 400 })
    }

    const body = await request.json()
    const role = body.role === undefined ? null : String(body.role)
    let active = null

    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        return NextResponse.json(
          { error: 'El estado activo debe ser verdadero o falso.' },
          { status: 400 }
        )
      }
      active = body.active
    }

    if (role !== null && !ROLES.includes(role)) {
      return NextResponse.json(
        { error: 'El rol debe ser "admin" o "employee".' },
        { status: 400 }
      )
    }

    if (userId === currentUser.id && (role !== null || active === false)) {
      return NextResponse.json(
        { error: 'No puedes cambiar tu propio rol ni desactivar tu cuenta.' },
        { status: 400 }
      )
    }

    const existing = await query('SELECT id, role, active FROM users WHERE id = $1', [userId])
    if (existing.rows.length === 0) {
      return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 })
    }

    const nextRole = role ?? existing.rows[0].role
    const nextActive = active ?? existing.rows[0].active

    const result = await query(
      `UPDATE users
       SET role = $1, active = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, name, email, role, active, created_at`,
      [nextRole, nextActive, userId]
    )

    return NextResponse.json({
      success: true,
      user: publicUser(result.rows[0]),
    })
  } catch (error) {
    return authErrorResponse(error)
  }
}
