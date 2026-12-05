import { getAdminAuditLogs } from '@/lib/actions/admin'
import { getAdminUser } from '@/lib/admin-auth'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { ScrollText, Clock } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string }>
}

export const metadata = { title: 'Registros de auditoria' }

export default async function AdminLogsPage({ searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))

  const { logs, total } = await getAdminAuditLogs(page)
  const totalPages = Math.ceil(total / 50)

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <ScrollText className="w-6 h-6 text-outline" />
        <div>
          <h1 className="text-xl font-bold text-on-surface">Registros de auditoria</h1>
          <p className="text-xs text-outline">
            Ações administrativas relevantes — {total.toLocaleString('pt-BR')} registro{total !== 1 ? 's' : ''} no total
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-outline-variant/30">
                <th className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-outline">Ação</th>
                <th className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-outline">Recurso</th>
                <th className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-outline">Administrador</th>
                <th className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-outline">Detalhes</th>
                <th className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-outline">Horário</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-outline text-sm">
                    Nenhum registro de auditoria encontrado.
                  </td>
                </tr>
              )}
              {logs.map((log) => (
                <tr key={log.id} className="border-b border-outline-variant/15 hover:bg-surface-container-highest/30 transition-colors">
                  <td className="px-4 py-3">
                    <code className="text-xs font-mono bg-surface-container px-2 py-0.5 rounded text-on-surface">
                      {log.action}
                    </code>
                  </td>
                  <td className="px-4 py-3 text-xs text-on-surface-variant">
                    {log.resource_type && (
                      <span className="block font-medium">{log.resource_type}</span>
                    )}
                    {log.resource_id && (
                      <span className="font-mono text-[10px] text-outline truncate block max-w-[120px]">
                        {log.resource_id}
                      </span>
                    )}
                    {!log.resource_type && !log.resource_id && '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-[10px] text-outline truncate block max-w-[140px]">
                      {log.admin_user_id}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-on-surface-variant max-w-[200px]">
                    {log.details ? (
                      <code className="text-[10px] font-mono text-outline break-all">
                        {JSON.stringify(log.details)}
                      </code>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-on-surface-variant whitespace-nowrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      {new Date(log.created_at).toLocaleString('pt-BR', {
                        month: 'short', day: 'numeric',
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-outline-variant/20">
            <p className="text-xs text-outline">Página {page} de {totalPages}</p>
            <div className="flex gap-2">
              {page > 1 && (
                <a href={`?page=${page - 1}`}
                  className="px-3 py-1.5 rounded-lg bg-surface-container text-xs font-medium text-on-surface-variant hover:bg-surface-container-highest/50 transition-colors">
                  Anterior
                </a>
              )}
              {page < totalPages && (
                <a href={`?page=${page + 1}`}
                  className="px-3 py-1.5 rounded-lg bg-primary/10 text-xs font-medium text-primary hover:bg-primary/20 transition-colors">
                  Próxima
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
