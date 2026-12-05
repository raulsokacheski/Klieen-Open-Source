import { redirect } from 'next/navigation'
import type { Viewport } from 'next'
import { getServerUser } from '@/lib/auth/server-user'

/**
 * Layout mínimo do modo atendimento — sem sidebar/topbar/bottom nav do dashboard.
 * resizes-content: no Android Chrome o teclado reduz a área útil (menos campo coberto).
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

export default async function AttendanceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getServerUser()
  if (!user) {
    redirect('/login')
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface text-on-surface">
      {children}
    </div>
  )
}
