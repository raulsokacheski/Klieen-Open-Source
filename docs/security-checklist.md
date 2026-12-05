# Checklist de segurança — KLIEEN

Revisão antes de publicar a sua instância. O banco é Postgres self-hosted. Itens antigos que citam painel Supabase Cloud não se aplicam a este pacote; a autenticação e os arquivos ficam na instância.

---

## 1. Segredos e repositório

| Item | OK |
|------|---|
| `.env` **não** está versionado (continua em `.gitignore`) | OK |
| Chaves **service role** / `SUPABASE_SECRET_KEY` só no servidor/CI, nunca no cliente ou PR público | ☐ |
| Membros da equipa sabem onde rodar variáveis em prod (hosting/CI), não só “copiar .env” | ☐ |

---

## 2. Supabase Auth

| Item | OK |
|------|---|
| **Leaked password protection** ativada — [doc](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) | **N/A** (plano **Free**; recurso em **Pro+**) |
| Política de senha alinhada ao produto (comprimento / complexidade), se aplicável | OK |
| URLs de redirect OAuth/callback só domínios permitidos (Auth → URL Configuration) | OK |

*Nota: em Free não há “leaked password protection”; ao subir para Pro, reabrir este item.*

---

## 3. Storage (`business-assets`, `support-attachments`, `patient-records`)

| Item | OK |
|------|---|
| Buckets necessários existem e políticas de **upload** continuam alinhadas aos paths do app (`professionals/<bizId>/`, etc.) | OK |
| Advisor **public bucket allows listing** no `business-assets`: política SELECT pública removida — migração `012_storage_business_assets_select_no_list.sql` — [Storage access control](https://supabase.com/docs/guides/storage/security/access-control) | OK |
| Bucket de dados sensíveis (`patient-records`) **não** público | OK |

*Nota: validar no browser imagens públicas (landing, fotos de profissionais) após deploy da migração 012; upload continua coberto pelas políticas `Owner: …` para `authenticated`.*

---

## 4. Base de dados (Postgres / RLS)

| Item | OK |
|------|---|
| **Database → Advisors → Security**: revisão periódica; INFO `RLS enabled no policy` nas 3 tabelas internas tratado com migração **013** | OK |
| Tabelas com **RLS sem política**: `admin_audit_logs`, `booking_native_notification_logs`, `global_booking_notification_templates` — políticas **deny** para `anon`/`authenticated`; acesso real só **service role** (`013_rls_deny_anon_authenticated_admin_tables.sql`) | OK |
| Fluxos multi-tenant: dados escopados por sessão/negócio no código (ex.: `active_business_id`, `getUserBusiness`, actions sem confiar em IDs crus do cliente) — manter em revisões de PR | OK |

*Revisitar Advisors após novas migrações; §6 cobre validação no app.*

---

## 5. Funções RPC (`SECURITY DEFINER`)

| Item | OK |
|------|---|
| Lista de RPC expostas revista: cada uma deve ser necessária na API pública ou ter `EXECUTE` restrito | OK (1.ª onda) |
| `anon` sem `EXECUTE` onde não for preciso — migração **014** revoga em `mark_late_schedules` e `get_my_admin_role` | OK |
| **Mantido de propósito para `anon`:** `nearby_businesses`, `search_businesses` (rotas `/api/v1/...` com `createMobileClient`) | — |
| **Ainda com lint possível:** `set_updated_at` (triggers; não revogar `anon` sem análise), outras — rever Advisors | ☐ futuro |

*Ref.: `014_revoke_anon_execute_internal_rpc.sql` · [lint 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)*

---

## 6. App (Next.js)

| Item | OK |
|------|---|
| Rotas `/api/**`: auth no servidor (`getUser`, Bearer mobile, `CRON_SECRET`); entrada validada em rotas sensíveis (ex.: `/api/v1/me/profile`, bookings, admin) | OK (revisão por amostragem; novas rotas: repetir padrão) |
| Server Actions em `src/lib/actions/`: retorno com mensagens seguras; erros de DB mapeados onde aplicável (`mapProfessionalPersistError`, storage, etc.) | OK (revisão contínua em PR) |
| Proxy (edge): Next.js 16 — `src/proxy.ts` com função `proxy` + `config.matcher`; sessão SSR + redirects `/home`, `/p/dashboard`, `/login` / `/register`, `/admin` (**não** usar `middleware.ts` junto — [doc](https://nextjs.org/docs/messages/middleware-to-proxy)) | OK |

*Camadas extra: layouts `(admin)`, `(b-dashboard)`, `(dashboard)`, `(client)` fazem `getUser()` + `redirect` no servidor.*

---


## 7. CLI e migrações (opcional por revisão)

| Item | OK |
|------|---|
| Schema: `db/migrations` + `npm run db:bootstrap` (Postgres da instância) | ☐ |
| Operação remota legada (Supabase Cloud) só se pedida + alvo confirmado | ☐ |
| Migrações aplicadas na ordem esperada no ambiente alvo | ☐ |

---

## Notas rápidas

- **GraphQL “table exposed”** nos advisors costuma ser sobre **descoberta do nome** da tabela; o bloqueio de **linhas** continua sendo o **RLS**. Tratar como prioridade média/baixa depois dos itens acima.
- Data da última revisão: _______________  
- Responsável: _______________
