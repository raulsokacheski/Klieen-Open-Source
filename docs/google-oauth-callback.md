# Login Google — callback web e fluxo no APK

> Esta cópia autentica no Postgres da instância. Ignore qualquer menção a projeto Supabase Cloud. O callback do Google é `https://SEU_DOMINIO/auth/callback`. No app, o retorno usa `klieen://auth/callback`.

Documentação do fluxo de autenticação OAuth com Google no KLIEEN: callback no Next.js e diferença entre browser e app Capacitor (Android).

**Relacionado:** [mobile-auth-redirect-urls.md](./mobile-auth-redirect-urls.md), [mobile-app.md](./mobile-app.md).

---

## Visão geral

O login com Google usa **Supabase Auth** (`signInWithOAuth`) com fluxo **PKCE**. O ponto de entrada é sempre:

```
POST /api/auth/google
```

O destino após o Google depende do contexto:

| Contexto | `redirectTo` (Supabase) | Onde o `code` é trocado por sessão |
|----------|-------------------------|-------------------------------------|
| **Browser web** | `https://<origin>/auth/callback?next=…` | Mesmo browser |
| **APK (Capacitor)** | `klieen://auth/callback?next=…` | WebView do app, em `/auth/callback` |

**Por que dois fluxos?** O Google bloqueia OAuth dentro de WebViews Android (`403: disallowed_useragent`). No APK, o login abre no **Chrome Custom Tabs** e volta ao app via **deep link** `klieen://`.

---

## Arquivos principais

| Arquivo | Papel |
|---------|-------|
| `src/app/api/auth/google/route.ts` | Inicia OAuth; define `redirectTo` (HTTPS ou `klieen://`) |
| `src/components/auth/AuthGoogleSection.tsx` | Botão Google no login/registro; intercepta submit no APK |
| `src/lib/mobile/open-native-browser.ts` | Abre URL do Google fora do WebView (Custom Tabs) |
| `src/lib/mobile/is-native-capacitor.ts` | Detecta shell nativo (`Capacitor` / `KlieenNative`) |
| `src/app/auth/callback/route.ts` | Route handler GET → `handleAuthCallback` |
| `src/lib/auth/handle-auth-callback.ts` | Troca `code` por sessão, beta gate, MFA, redirect |
| `src/components/mobile/MobileDeepLinkHandler.tsx` | Listener JS `appUrlOpen` → navega para `/auth/callback` |
| `mobile/android/.../MainActivity.java` | Custom Tabs (`KlieenNative.openUrl`) + deep link nativo |
| `mobile/android/app/src/main/AndroidManifest.xml` | Intent filters `klieen://` e App Links HTTPS |
| `public/.well-known/assetlinks.json` | Verificação App Links (preencher SHA-256 do keystore) |

---

## Fluxo no browser (web)

```mermaid
sequenceDiagram
    participant U as Usuário
    participant P as Página /login
    participant API as POST /api/auth/google
    participant G as Google
    participant SB as Supabase Auth
    participant CB as GET /auth/callback

    U->>P: Clica "Google"
    P->>API: Form POST (next=/home)
    API-->>P: Set-Cookie PKCE + redirect 303 → Google
    P->>G: Autorização OAuth
    G->>SB: Callback Supabase
    SB->>CB: Redirect https://host/auth/callback?code=…
    CB->>CB: exchangeCodeForSession(code)
    CB->>U: Redirect /home (ou /login/mfa)
```

### Detalhes

1. O formulário em `AuthGoogleSection` faz `POST` para `/api/auth/google` com campo oculto `next` (ex.: `/home`).
2. O route handler grava o cookie **PKCE** (`code_verifier`) e redireciona (303) para a URL de autorização do Supabase/Google.
3. Após o login, o Supabase redireciona para:
   ```
   https://<origin>/auth/callback?next=<path-seguro>
   ```
4. `handleAuthCallback` chama `exchangeCodeForSession(code)` e redireciona para `next`.

O `origin` vem de `resolveRequestPublicOrigin` (env `NEXT_PUBLIC_APP_URL`, proxy headers, etc.) — ver `src/lib/request-public-origin.ts`.

---

## Fluxo no APK (Capacitor Android)

```mermaid
sequenceDiagram
    participant U as Usuário
    participant WV as WebView
    participant API as POST /api/auth/google
    participant CT as Chrome Custom Tabs
    participant G as Google
    participant SB as Supabase Auth
    participant MA as MainActivity

    U->>WV: Clica "Google" em /login
    WV->>API: POST JSON + X-Klieen-Client: capacitor
    API-->>WV: Set-Cookie PKCE + JSON { url }
    WV->>CT: KlieenNative.openUrl(url) ou Browser.open
    CT->>G: OAuth Google
    G->>SB: Autorização
    SB->>CT: Redirect klieen://auth/callback?code=…
    CT->>MA: Intent (deep link)
    MA->>WV: loadUrl https://host/auth/callback?code=…
    WV->>WV: GET /auth/callback → exchangeCodeForSession
    WV->>U: Redirect /home (ou MFA)
```

### 1. Detecção de app nativo

`AuthGoogleSection` intercepta o `onSubmit` quando `isNativeCapacitor()` é verdadeiro:

- `window.Capacitor` presente (bridge do APK), ou
- `window.KlieenNative.openUrl` injetado pela `MainActivity`.

No web, o form segue o POST normal (sem interceptação).

### 2. POST com JSON

`startNativeGoogleOAuth` envia:

```http
POST /api/auth/google
Accept: application/json
X-Klieen-Client: capacitor
```

O body inclui `client=capacitor` e os mesmos campos do form (`next`, `beta_code` se gate ativo).

A API responde `{ "url": "https://…supabase…/authorize?…" }` com `redirectTo`:

```
klieen://auth/callback?next=%2Fhome
```

### 3. Abertura no Custom Tab

`openNativeBrowser` tenta, nesta ordem:

1. `window.KlieenNative.openUrl(url)` — interface Java na `MainActivity`
2. `@capacitor/browser` (`Browser.open`)

O Google **nunca** abre dentro do WebView (`allowNavigation` do Capacitor não inclui `accounts.google.com`).

### 4. Volta via deep link

**AndroidManifest** registra:

```xml
<data android:scheme="klieen" android:host="auth" android:pathPrefix="/callback" />
```

`MainActivity` (modo `singleTask`) recebe `klieen://auth/callback?code=…&next=…` e converte para URL HTTPS no WebView atual:

```
https://<host-do-webview>/auth/callback?code=…&next=…
```

Isso é essencial: o cookie PKCE foi gravado no WebView no passo 2; o exchange precisa rodar **no mesmo WebView**.

**Redundância JS:** `MobileDeepLinkHandler` (montado em `src/app/layout.tsx`) escuta `App.addListener('appUrlOpen')`, fecha o Custom Tab e navega para `/auth/callback`. Cobre o caso em que o bridge Capacitor entrega o URL antes/depois do handler nativo.

### 5. Callback e sessão

O GET `/auth/callback` é idêntico ao web: `handleAuthCallback` troca o `code`, aplica gate beta, checa MFA e redireciona.

---

## O que `handleAuthCallback` faz

Arquivo: `src/lib/auth/handle-auth-callback.ts`

1. Lê query params: `code`, `token_hash`, `type`, `next`
2. **Recovery:** `token_hash` + `type=recovery` → `verifyOtp` → `/reset-password`
3. **OAuth:** `code` → `exchangeCodeForSession`
   - Gate beta (`enforceBetaGateAfterOAuth`) — pode deslogar e redirecionar
   - Destino: `next` sanitizado (`toSafeNextPath` — só paths internos `/…`)
4. **Troca de e-mail:** `token_hash` + `type=email_change` → `/settings/conta` com mensagem
5. **MFA:** se `isMfaGateActive`, redirect `/login/mfa?next=…`
6. **Fallback:** link inválido/expirado → `/login?message=…`

Também usado por `/auth/callback/reset-password` (recuperação de senha).

---

## Configuração no Supabase Auth

Cadastrar em **Authentication → URL Configuration** (DEV e produção).

### DEV (`Klieen_DEV` — `seu-projeto-dev`)

- Site URL: `https://dev.agenda.exemplo.com`
- Redirect URLs (allow list):
  - `http://localhost:3000/**`
  - `https://dev.agenda.exemplo.com/**`
  - **`klieen://auth/callback`** ← obrigatório para o APK

### Produção (`sua-instancia` — `seu-projeto`)

- `https://agenda.exemplo.com/auth/callback`
- `https://agenda.exemplo.com/auth/callback/reset-password`
- **`klieen://auth/callback`**

Sem `klieen://auth/callback` na allow list, o Supabase rejeita o redirect após o Google no app.

---

## Configuração no Google Cloud Console

No cliente OAuth usado pelo Supabase, incluir o callback do projeto Supabase:

| Ambiente | Redirect URI no Google |
|----------|------------------------|
| DEV | `https://seu-projeto.exemplo/auth/v1/callback` |
| Produção | `https://seu-projeto.exemplo/auth/v1/callback` |

O app **não** registra `klieen://` no Google — o deep link é configurado só no Supabase (`redirectTo`).

---

## Configuração Android (APK)

### Flavors

| Flavor | `applicationId` | URL padrão WebView |
|--------|-----------------|-------------------|
| `local` | `br.com.klieen.app.local` | Seletor Prod / Dev / IP LAN |
| `dev` | `br.com.klieen.app.dev` | `https://dev.agenda.exemplo.com` |
| `prod` | `br.com.klieen.app` | `https://agenda.exemplo.com` |

Gerar config: `cd mobile && npm run sync:<flavor>`.

### Intent filters (`AndroidManifest.xml`)

1. **Custom scheme** — OAuth principal:
   - `klieen://auth/callback`
2. **App Links HTTPS** — fallback (requer `assetlinks.json` válido):
   - `https://agenda.exemplo.com/auth/callback`
   - `https://dev.agenda.exemplo.com/auth/callback`

`launchMode="singleTask"` na `MainActivity` evita múltiplas instâncias ao voltar do Custom Tab.

### App Links (`public/.well-known/assetlinks.json`)

Deve listar os `package_name` dos flavors e os **SHA-256** reais dos keystores (debug e release). Hoje o arquivo usa placeholders `REPLACE_WITH_*` — App Links HTTPS só funcionam após preencher.

### Plugins Capacitor

- `@capacitor/browser` — Custom Tabs
- `@capacitor/app` — evento `appUrlOpen` (deep link JS)
- `androidx.browser:browser` — Custom Tabs na `MainActivity`

---

## Gate beta e registro

Se o gate beta estiver ativo (`isBetaSignupGateEnabled`):

- No registro com Google, o form exige `beta_code`
- Código válido → cookie HTTP-only `BETA_PENDING` (10 min) antes do redirect OAuth
- Após OAuth, `enforceBetaGateAfterOAuth` valida/consuma o código

Mesma lógica no web e no APK (campos enviados no POST / fetch).

---

## Troubleshooting

| Sintoma | Causa provável | O que verificar |
|---------|----------------|-----------------|
| `403 disallowed_useragent` no APK | OAuth abriu no WebView | `AuthGoogleSection` deve interceptar submit; `openNativeBrowser` deve abrir Custom Tab |
| Redirect inválido após Google no APK | `klieen://auth/callback` não está no Supabase | URL Configuration do projeto correto (DEV vs prod) |
| Sessão não criada após voltar ao app | PKCE cookie perdido | Deep link deve carregar `/auth/callback` **no mesmo WebView** que fez o POST; não abrir callback no Chrome externo |
| Funciona no web, falha no APK | Ambiente Supabase errado | Internal com picker DEV precisa redirect URLs do DEV cadastradas |
| App Links HTTPS não abrem o APK | `assetlinks.json` incompleto | Preencher SHA-256; publicar em `agenda.exemplo.com/.well-known/assetlinks.json` |
| "Browser nativo indisponível" | Bridge `KlieenNative` / plugin Browser ausente | Rebuild APK; conferir `MainActivity` e `@capacitor/browser` no sync |

---

## Referência rápida de URLs

```
Início OAuth:     POST /api/auth/google
Callback web:     GET  /auth/callback?code=…&next=…
Callback APK:     klieen://auth/callback?code=…&next=…  →  WebView GET /auth/callback?…
Pós-login:        /home  (ou /login/mfa, /reset-password, /settings/conta)
Supabase Google:  https://<ref>.supabase.co/auth/v1/callback
```

Auth URLs **não** usam `ASAAS_CHECKOUT_CALLBACK_BASE_URL` (billing é separado).
