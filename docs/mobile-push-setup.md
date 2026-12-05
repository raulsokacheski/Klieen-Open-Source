# Push mobile KLIEEN

> Use um projeto Firebase seu. Não reutilize id, `google-services.json` nem service account de outra instalação. O exemplo deste repositório deixa esses campos vazios.

Guia para ligar notificações push (FCM + Capacitor) na sua instância.

## Visão rápida

```
APK Capacitor (Android)
  → permissão + token FCM
  → Preferences / KlieenNative (token pendente)
  → POST /api/me/push/register (após login)
  → user_push_devices (Supabase)
  → servidor envia via FCM (FIREBASE_SERVICE_ACCOUNT_JSON)
```

**Pacientes:** push de paciente ficou de fora por enquanto. Só **equipe** (dono / profissional / secretariado), com escopo antivazamento.

### Eventos de push (equipe)

| Evento | Origem |
|--------|--------|
| Nova solicitação de agendamento | Aceite do fluxo de booking |
| Agendamento confirmado | Aceite / auto-aceite |
| Agenda de amanhã (digest ~18h) | Cron `send-professional-agenda-preview` |
| WhatsApp indisponível / falha ao avisar paciente | `booking-channel` (mesmo gate do alerta de falha) |

Código principal:

- `mobile/scripts/bootstrap.js` — permissão + token cedo
- `src/components/mobile/MobilePushBootstrap.tsx` — sync após login
- `src/lib/mobile/push-plugin.ts` — bridge Capacitor + fallback `KlieenNative`
- `src/lib/push/` — `devices.ts`, `fcm.ts`, `recipients.ts`, `send-booking-push.ts`
- `mobile/android/.../MainActivity.java` — `getPendingFcmToken` / `clearPendingFcmToken`

Migrations de schema:

- `356_user_push_devices.sql`
- `357_user_push_devices_revoke_anon.sql`
- `358_user_push_devices_authenticated_grants.sql`
- `364_user_push_devices_app_variant_dev.sql` (`app_variant`: `local` \| `internal` \| `dev` \| `prod`)

---

## 1. Software no computador

| Ferramenta | Para quê | Notas |
|------------|----------|--------|
| **Git** | Código | Clone deste repositório |
| **Node.js LTS** (20+) + npm | Web + `mobile/` | Na raiz: `npm install`; em `mobile/`: `npm install` |
| **Android Studio** (com SDK) | Emulador + build APK | Use JBR do Studio como `JAVA_HOME` |
| **JDK do Android Studio** | Gradle | `C:\Program Files\Android\Android Studio\jbr` (Windows) |
| **Emulador com Google Play** | FCM | API 33+; imagem **Google Play** (não só “Google APIs”) |
| **Firebase CLI** (via npx) | Login no seu projeto | `npx -y firebase-tools@latest login` |
| **adb** (SDK platform-tools) | Logcat / Preferences | Costuma vir com o Android SDK |

Opcional mas útil:

- **Coolify** (ou outro host) — variáveis de ambiente do servidor
- **Postgres** — schema via `db/migrations` + `npm run db:bootstrap`

### Java (erro comum)

Se o `PATH` aponta para Java 8, o Gradle quebra. Sempre:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd mobile\android
.\gradlew.bat installProdDebug
```

---

## 2. Contas e projetos

O schema sobe no Postgres desta instância (`db/migrations` + `npm run db:bootstrap`).

### Firebase

Crie um projeto Firebase seu. Apps Android: `br.com.klieen.app` e `br.com.klieen.app.dev`.

O arquivo `mobile/android/app/google-services.json` fica fora do Git. Use o `.example` como modelo.

No servidor, a variável de runtime (não só de build):

```text
FIREBASE_SERVICE_ACCOUNT_JSON=<JSON da service account do SEU projeto, em uma linha>
```

Sem ela, o app pode registrar o token, mas o servidor não envia o push.

O cron de resumo da agenda usa `CRON_SECRET`:

```text
GET /api/internal/cron/send-professional-agenda-preview
Authorization: Bearer <CRON_SECRET>
```

Agende isso no Coolify (scheduled task) ou no cron do host onde o app está.

---

## 3. Firebase CLI

```powershell
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use SEU_PROJETO
```

Dá para testar um envio no [Firebase Console → Messaging](https://console.firebase.google.com) com um token de `user_push_devices`.

---

## 4. Variáveis locais (`.env` / `.env.local`)

Na raiz do web (servidor), para testar envio automático no `npm run dev`:

- `DATABASE_URL` (Postgres desta instância)
- `FIREBASE_SERVICE_ACCOUNT_JSON` (JSON; escape do `$` se necessário)
- Não usar `SUPABASE_URL` / `SUPABASE_ANON_KEY` Cloud como fluxo padrão neste repo

**Nunca** commitar `.env` / service account.

Mobile: o flavor define a URL (`sync:prod` → `agenda.exemplo.com`, `sync:dev` → `dev.agenda.exemplo.com`).

---

## 5. Build e teste do APK

```powershell
cd mobile
npm install
npm run sync:prod
npx cap sync android
cd android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat uninstallProdDebug   # opcional: limpar dados
.\gradlew.bat installProdDebug
```

- Variant: **`prodDebug`** para produção / **`devDebug`** para `dev.agenda.exemplo.com`
- Emulador ligado **antes** do `install`
- Aceitar **Allow notifications**
- Login (ex. conta de teste)
- Painel `/home` ou `/b/dashboard` — o bootstrap de push deve registrar o token

Conferir token (produção = `sua-instancia`):

```sql
SELECT u.email, left(d.fcm_token, 40), d.app_variant, d.last_seen_at
FROM auth.users u
JOIN public.user_push_devices d ON d.user_id = u.id
ORDER BY d.last_seen_at DESC
LIMIT 20;
```

Token ainda no aparelho (debug):

```powershell
adb shell "run-as br.com.klieen.app cat /data/data/br.com.klieen.app/shared_prefs/CapacitorStorage.xml"
```

Chave: `klieen_pending_fcm_token` (some após sync com sucesso).

---

## 6. Checklist rápido “PC novo”

- [ ] Clone + `npm install` (raiz) + `npm install` em `mobile/`
- [ ] Android Studio + emulador Google Play + `JAVA_HOME` do JBR
- [ ] `google-services.json` em `mobile/android/app/`
- [ ] Firebase CLI logada no projeto que você criou
- [ ] `FIREBASE_SERVICE_ACCOUNT_JSON` no servidor
- [ ] Cron do resumo da agenda chamando a rota com `CRON_SECRET`
- [ ] APK rebuildado após mudanças em `bootstrap.js` / `MainActivity`

---

## 7. Segurança / antivazamento (resumo)

Destinatários: `src/lib/push/recipients.ts`

- **Dono:** eventos do negócio
- **Profissional:** só os dele
- **Secretariado:** só profissionais/unidades que assiste

Push de falha WhatsApp **não** inclui telefone nem stack de erro — só contexto mínimo (nome + data/hora).

---

## 8. Docs relacionadas

- [mobile-app.md](./mobile-app.md) — shell Capacitor geral
- [mobile-auth-redirect-urls.md](./mobile-auth-redirect-urls.md) — OAuth / deep links
- `db/MIGRATIONS.md` — numeração de migrations
