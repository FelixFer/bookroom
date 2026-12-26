import { getServerSession } from 'next-auth/next'
import { authOptions } from '@/auth'
import { RoomNav } from '@/app/_components/room/RoomNav'
import { SanctuaryProvider } from '@/app/_components/room/SanctuaryContext'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getServerSession(authOptions)
  const userName = session?.user?.name ?? session?.user?.email ?? ''

  if (!session) return <>{children}</>

  return (
    <SanctuaryProvider>
      <RoomNav userName={userName} />
      {children}
    </SanctuaryProvider>
  )
}
