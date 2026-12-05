import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth'

export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'No autenticado.' }, { status: 401 })
    }
    return NextResponse.json({ user })
  } catch (error) {
    console.error('Error checking session:', error)
    return NextResponse.json(
      { error: 'No se pudo verificar la sesión.' },
      { status: 500 }
    )
  }
}
