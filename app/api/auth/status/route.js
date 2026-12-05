import { NextResponse } from 'next/server'
import { countUsers, getSessionUser } from '@/lib/auth'

export async function GET() {
  try {
    const [user, users] = await Promise.all([getSessionUser(), countUsers()])
    return NextResponse.json({
      authenticated: Boolean(user),
      user,
      needsSetup: users === 0,
    })
  } catch (error) {
    console.error('Error checking authentication status:', error)
    return NextResponse.json(
      { error: 'No se pudo verificar el estado de autenticación.' },
      { status: 500 }
    )
  }
}
