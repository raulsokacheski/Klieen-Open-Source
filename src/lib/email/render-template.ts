import 'server-only'

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { renderGoTemplate } from '@/lib/email/go-template'

export type AuthEmailTemplateId =
  | 'confirm-signup'
  | 'invite'
  | 'recovery'
  | 'professional-invite-notice'

const TEMPLATE_FILES: Record<AuthEmailTemplateId, string> = {
  'confirm-signup': 'confirm-signup.html',
  invite: 'invite.html',
  recovery: 'recovery.html',
  'professional-invite-notice': 'professional-invite-notice.html',
}

export function loadAuthEmailTemplate(id: AuthEmailTemplateId): string {
  const file = TEMPLATE_FILES[id]
  const full = path.join(process.cwd(), 'docs', 'email-templates', file)
  return readFileSync(full, 'utf8')
}

export function renderAuthEmailTemplate(
  id: AuthEmailTemplateId,
  vars: Record<string, string>,
): string {
  return renderGoTemplate(loadAuthEmailTemplate(id), vars)
}
