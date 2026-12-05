import { redirect } from 'next/navigation'
import LoginForm from '@/components/login-form'
import { countUsers, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  const user = await getSessionUser()
  if (user) redirect('/')

  const needsSetup = (await countUsers()) === 0
  return <LoginForm needsSetup={needsSetup} />
}
