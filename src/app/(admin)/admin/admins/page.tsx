import { getAdminAdmins } from '@/lib/actions/admin'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { AddAdminForm } from './add-admin-form'
import { AdminRoleEditor } from './admin-role-editor'
import { getAdminUser as getAdmin } from '@/lib/admin-auth'

export default async function AdminAdminsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const currentAdmin = await getAdmin(user.id)
  if (!currentAdmin || currentAdmin.role !== 'full_access') redirect('/admin/dashboard')

  const admins = await getAdminAdmins()

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-xl font-bold text-on-surface">Administradores</h1>
          <p className="text-xs text-outline">Gerenciar contas de administrador — apenas acesso total</p>
        </div>
      </div>

      {/* Current admins */}
      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/30">
          <p className="text-sm font-semibold text-on-surface">Administradores atuais</p>
        </div>
        <div className="divide-y divide-outline-variant/15">
          {admins.length === 0 ? (
            <p className="text-center py-8 text-sm text-outline">Nenhum administrador encontrado.</p>
          ) : (
            admins.map((admin) => (
              <div key={admin.id} className="flex items-center gap-4 px-5 py-4">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  admin.role === 'full_access' ? 'bg-primary/10' : 'bg-secondary/10'
                }`}>
                  {admin.role === 'full_access'
                    ? <ShieldCheck className="w-4 h-4 text-primary" />
                    : <ShieldAlert className="w-4 h-4 text-secondary" />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-on-surface truncate">{admin.email}</p>
                  <p className="text-[10px] text-outline font-mono truncate">{admin.user_id}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {!admin.is_active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-error/10 text-error font-medium">
                      Inativo
                    </span>
                  )}
                  {admin.user_id === user.id ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                      Você
                    </span>
                  ) : (
                    <AdminRoleEditor
                      adminId={admin.id}
                      currentRole={admin.role}
                      isActive={admin.is_active}
                    />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add admin */}
      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <p className="text-sm font-semibold text-on-surface">Adicionar administrador</p>
        <p className="text-xs text-outline">
          O usuário já precisa ter uma conta. Informe o e-mail para conceder acesso de admin.
        </p>
        <AddAdminForm />
      </div>
    </div>
  )
}
