# Templates — notificações de segurança (referência de copy)

HTML no padrão visual do `magic-link-otp.html` (marca KLIEEN, gradiente `#005061`, card 560px). A autenticação desta cópia é local; estes arquivos são referência de texto para o SMTP.

## Arquivos

| Evento | Arquivo | Variáveis (legado) |
|---|---|---|
| Password changed | `password-changed.html` | `{{ .Email }}`, `{{ .SiteURL }}` |
| Email address changed | `email-changed.html` | `{{ .OldEmail }}`, `{{ .Email }}`, `{{ .SiteURL }}` |
| Phone number changed | `phone-changed.html` | `{{ .Email }}`, `{{ .OldPhone }}`, `{{ .Phone }}`, `{{ .SiteURL }}` |
| Sign-in method linked | `identity-linked.html` | `{{ .Email }}`, `{{ .Provider }}`, `{{ .SiteURL }}` |
| Sign-in method removed | `identity-unlinked.html` | `{{ .Email }}`, `{{ .Provider }}`, `{{ .SiteURL }}` |
| MFA method added | `mfa-factor-enrolled.html` | `{{ .Email }}`, `{{ .FactorType }}`, `{{ .SiteURL }}` |
| MFA method removed | `mfa-factor-unenrolled.html` | `{{ .Email }}`, `{{ .FactorType }}`, `{{ .SiteURL }}` |

## Observações

- `{{ .FactorType }}` e `{{ .Provider }}` vinham do Auth em inglês (ex.: `totp`, `google`); o CSS usa `text-transform:capitalize`.
- CTA aponta para `{{ .SiteURL }}/settings/conta`.
