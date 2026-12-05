# Redirects de login no app

O app Android abre o site da sua instância. O callback do Google volta para o scheme do app.

- Produção: `klieen://auth/callback`
- Desenvolvimento: `klieen-dev://auth/callback`
- Web: `https://SEU_DOMINIO/auth/callback`

Defina o domínio com `MOBILE_PROD_URL`, `MOBILE_DEV_URL` e `NEXT_PUBLIC_APP_URL`. O host de desenvolvimento que usa o scheme `klieen-dev` é `NEXT_PUBLIC_DEV_HOST`.

No Google Cloud Console, a URI de redirect autorizada é a URL pública da **sua** instância (`/auth/callback`), não um projeto de outra pessoa.

No `AndroidManifest` de cada flavor, troque o `android:host` para o domínio que você realmente usa antes de publicar o APK.
