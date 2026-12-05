# KLIEEN Mobile (Capacitor Android)

App shell WebView. O Next.js continua no servidor; o APK só embute bootstrap + plugins.

As URLs abaixo são exemplo. Antes de gerar o APK, defina `MOBILE_PROD_URL` e `MOBILE_DEV_URL` e rode o sync do flavor.

## Apps separados (Dev × Produção)

Dois APKs distintos — podem ficar instalados **ao mesmo tempo** no celular:

| Flavor | Nome no celular | applicationId | Abre sempre |
|--------|-----------------|---------------|-------------|
| **dev** | KLIEEN Dev | `br.com.klieen.app.dev` | `https://dev.agenda.exemplo.com/login` |
| **prod** | KLIEEN | `br.com.klieen.app` | `https://agenda.exemplo.com/login` |
| **local** | KLIEEN Local | `br.com.klieen.app.local` | Seletor Prod / Dev / IP local (só dev no PC) |

Sem seletor de ambiente nos apps **Dev** e **Prod** — não há risco de logar no ambiente errado.

**OAuth:** cada APK usa deep link próprio — Dev `klieen-dev://`, Prod `klieen://`. Cadastre no Supabase DEV `klieen-dev://**` e em produção `klieen://**`.

```bash
cd mobile
npm install

# App de desenvolvimento (dev.agenda.exemplo.com)
npm run android:dev
# ou build APK:
npm run sync:dev && npx cap sync android
cd android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleDevDebug

# App de produção (agenda.exemplo.com)
npm run android:prod
# ou:
.\gradlew.bat assembleProdDebug
```

APKs:

- Dev: `mobile/android/app/build/outputs/apk/dev/debug/app-dev-debug.apk`
- Prod: `mobile/android/app/build/outputs/apk/prod/debug/app-prod-debug.apk`

No Android Studio: variant `devDebug` ou `prodDebug`.

**Local (IP do PC):** flavor `local` — digite o IPv4 do `npm run dev` (porta `3000`). Servidor na LAN: `npm run dev -- -H 0.0.0.0`.

## Auth

- Google no **app**: Custom Tabs (`@capacitor/browser`) — WebView sozinho é bloqueado pelo Google
- Google no **web**: `POST /api/auth/google` com redirect HTTPS
- Redirect URLs: ver [mobile-auth-redirect-urls.md](./mobile-auth-redirect-urls.md) — **cadastre `klieen://**` no Supabase**
- Deep links: `klieen://auth/callback` + App Links HTTPS (`public/.well-known/assetlinks.json` — preencher SHA-256 do keystore)
- **Sessão:** cookies ficam no origin remoto. Na reabertura, o app vai direto para `/login` (sem sessão) ou o servidor redireciona para o painel.
- **Android:** `MainActivity` persiste cookies do WebView (`CookieManager.flush()` ao ir para background).

### Instalar no celular

Envie o `.apk` (WhatsApp, USB, etc.) ou use Android Studio → Run no device.

## Push (FCM)

Guia completo (outro PC, MCP, Firebase, Coolify, build APK): **[mobile-push-setup.md](./mobile-push-setup.md)**.

Resumo:

1. Firebase: apps Android `br.com.klieen.app.dev` e `br.com.klieen.app`
2. `google-services.json` em `mobile/android/app/`
3. Servidor: `FIREBASE_SERVICE_ACCOUNT_JSON`
4. Migrations `356`–`358` + `364` (`user_push_devices`)

## Intro (vídeo de abertura)

Na **primeira** abertura do flavor `local`, o bootstrap pode tocar `intro.mp4`. Nos apps **Dev** e **Prod**, a reabertura pula intro e vai direto ao login.

## Botão Voltar

`MobileBackButtonHandler`: fecha drawer → `history.back` → na home double-back → `App.exitApp()`.

## Play Store

Flavor **prod** (`br.com.klieen.app`) — distribuição oficial. **dev** é só para testes internos.

## Distribuição via web (`/app`)

- Página: `https://agenda.exemplo.com/app`
- Download: `/api/app/download` (APK prod)
