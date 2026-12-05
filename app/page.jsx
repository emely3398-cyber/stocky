import { redirect } from 'next/navigation'
import InventoryApp from '@/components/inventory-app-new'
import { getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return <InventoryApp user={user} />
}
