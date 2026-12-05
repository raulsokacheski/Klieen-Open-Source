# Templates de e-mail — referência de copy

Layout KLIEEN (gradiente `#005061`, card 560px). A autenticação desta cópia é local (Postgres). Estes HTML são referência de texto para o SMTP que você configurar.

Usados em runtime por `src/lib/email/render-template.ts` (SMTP Hostinger / `KLIEEN_EMAIL_MODE=smtp`).
Também servem de referência de copy para OTP e notificações de segurança ainda não ligadas ao transporte.

## Authentication

| Template | Arquivo | Assunto |
|---|---|---|
| Confirm signup | `confirm-signup.html` | `[Klieen] Confirme seu e-mail para finalizar o cadastro` |
| Invite | `invite.html` | `[Klieen] Convite para criação de conta` |
| Professional invite notice (conta já ativa) | `professional-invite-notice.html` | `[Klieen] Você foi convidado para {{ .BusinessName }}` |
| Magic link / OTP (2FA) | `magic-link-otp.html` | `[Klieen] {{ .Token }} — verificação em duas etapas` |
| Reset password | `recovery.html` | `[Klieen] Redefinir sua senha` |
| Change email | `email-change.html` | `[Klieen] Confirme seu novo endereço de e-mail` |
| Reauthentication | `reauthentication.html` | `[Klieen] Seu código de verificação é {{ .Token }}` |

**Links one-shot (não usar `ConfirmationURL`):** recovery, invite, confirmação de cadastro e troca de e-mail usam `token_hash` apontando para `/auth/callback` (ou RedirectTo). O GET **não** consome o token — páginas intermediárias (`/confirm-link`, `/invite/accept`) confirmam só no clique, para scanners de e-mail não queimarem o link.

## Security notifications

Ver `security/README.md`.
