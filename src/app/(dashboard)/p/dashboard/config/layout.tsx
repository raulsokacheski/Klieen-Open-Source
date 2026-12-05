import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'

export const metadata = { title: 'Config. do Painel — KLIEEN' }

export default function DashboardConfigLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <DashboardPageContainer>{children}</DashboardPageContainer>
}
