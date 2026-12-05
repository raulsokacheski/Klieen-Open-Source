# Migrations — ordem de execução

Arquivos **planos** em `db/migrations/` (schema do Postgres nosso; sem pasta `supabase/` para migrations).
A ordenação é **lexicográfica pelo nome do arquivo**.

**Padrão (sandbox Coolify):** criar SQL aqui e aplicar no Postgres local com `npm run db:bootstrap`. Supabase remoto é legado — só sob pedido explícito.

## Faixas

| Faixa | Formato | Descrição |
|-------|---------|-----------|
| **001–019** | `NNN_snake_case.sql` | Baseline manual, sequencial |
| **200–215** | `NNN_snake_case.sql` | Legado consolidado (ex-timestamps `202606…`, renomeado em jun/2026) |
| **300–999** | `NNN_snake_case.sql` | Novas migrations (faixa ativa) |

**Próximo número:** listar `*.sql`, pegar o maior `NNN ≥ 300`, somar 1. Ver `.cursor/rules/supabase-migrations-workflow.mdc`.

## Sequência atual (foco recente)

Arquivos locais: `001`…`019`, `200`…`215`, `300`…`393` (ver `Get-ChildItem db/migrations/*.sql`).

**Push mobile:** `356`–`358`, `364` (`user_push_devices` + `app_variant` com `dev`).
**Push admin:** `365` (`admin_push_broadcasts` — histórico de envio manual).
**Sessão:** `379` (pause) · `380` (pré-atendimento pronto + session_controller) · `381` (ficha secretariado + `pre_attendance_ready_by`).
**RLS:** `382`–`383` (`booking_requests.user_id` no INSERT/UPDATE) · `384` (secretariado só escreve `business_closed_dates` de profissional assistido) · `385` (clínica: vinculado sem DELETE / receita travada imutável; secretariado declaration/receipt só assistidos) · `386` (secretariado SELECT ficha só de profissional assistido; substitui policy ampla da 335).
**Auth MFA TOTP local:** `387` (`app_user_totp_factors` + `app_user_totp_challenges`; secret cifrado com `PROFILE_ENCRYPTION_KEY`).
**Auth MFA e-mail OTP stub:** `388` (`user_mfa_email_otp_rate.otp_code_hash` / `otp_expires_at` — OTP local sem SMTP).
**Auth e-mail SMTP (confirmação / convite):** `389` (`email_confirm_*` + `invite_token_*` + `password_reset_*` em `app_users`).
**Página pública:** `390` (`business_professionals.show_on_public_page` — ocultar da vitrine sem desativar).
**Pós-restore Coolify:** `391` (`booking_requests.patient_email` / `patient_birth_date`) · `392` (`ensure_business_patient_identity` libera secretariado/staff linkado).
**WhatsApp templates:** `393` (`{{location_maps_or_address}}` — Maps se disponível, senão endereço).
**Histórico paciente:** `395` (`patient_activity_events` — timeline de cadastro/edição/agendamento/status).
**Página pública:** `396` (`business_services.show_on_public_page` — serviço só da agenda interna).
**Agenda interna:** `398` (secretariado e profissional vinculado leem serviço oculto da vitrine).

Se a `364` aparecer no remoto como timestamp (`20260713…`), alinhar só o histórico:

```sql
UPDATE supabase_migrations.schema_migrations
SET version = '364', name = 'user_push_devices_app_variant_dev'
WHERE version LIKE '20260713%' AND name LIKE '%364%user_push%';
```

(SQL da constraint **não** reexecutar — já aplicada.)

## Mapa legado (timestamps → numérico)

| Novo | Antigo (timestamp) |
|------|---------------------|
| 200 | 20260617020449 |
| 201 | 20260617023238 |
| 202 | 20260617025927 |
| 203 | 20260617062855 |
| 204 | 20260618120000 |
| 205 | 20260619011906 |
| 206 | 20260619012319 |
| 207 | 20260619140000 |
| 208 | 20260619160000 |
| 209 | 20260619180000 |
| 210 | 20260619190000 |
| 211 | 20260619200000 |
| 212 | 20260619233355 |
| 213 | 20260620014259 |
| 214 | 20260620123347 |
| 215 | 20260620123356 |

Renomeação feita só no **histórico** (`schema_migrations`) e nos arquivos locais — **SQL não foi reexecutado**.

## Remoto legado (fora do fluxo deste sandbox)

O fluxo ativo é **só Postgres local** (`npm run db:bootstrap`). Não há pasta `supabase/` nem CLI remoto como padrão.

Refs históricos (outro git / Cloud legado — só se o usuário pedir e confirmar o alvo):

| Ambiente | Nome | Project ref |
|----------|------|-------------|
| DEV | Klieen_DEV | `otefcczjtxbwjgkedehx` |
| Produção | klieen_web | `phvribhhcibfqwxquiuo` |
