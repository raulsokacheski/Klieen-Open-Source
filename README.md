# Klieen by ConectaKS

Sistema de agenda para consultórios e clínicas: página pública de agendamento, painel, prontuário, lembretes e financeiro. Você hospeda a sua instância. O código é livre sob a [licença MIT](LICENSE).

A ConectaKS desenvolve o software. Quem sobe o sistema é o controlador dos dados dos pacientes (LGPD). Preencha `LEGAL_NAME`, `LEGAL_CNPJ`, `LEGAL_ADDRESS` e `LEGAL_SUPPORT_EMAIL` antes de colocar a instância no ar.

Canal: **Conecta KS Club**. Quando o endereço do canal e do repositório existirem, defina `NEXT_PUBLIC_KLIEEN_COMMUNITY_URL` e `NEXT_PUBLIC_KLIEEN_REPO_URL`.

## Para quem é

- Optometristas e outros profissionais que atendem com hora marcada
- Clínicas pequenas e médias, com uma ou mais unidades
- Quem quer o sistema na própria VPS (Coolify ou Docker), sem depender de um SaaS de terceiro

## O que o sistema faz

- Conta, login e sessão no Postgres
- Cadastro do negócio e link público (`/seu-slug`)
- Pedidos de agendamento, agenda, profissionais, serviços e horários
- Prontuário e documentos clínicos
- Planos e cobrança **se** você configurar o Asaas
- E-mail, WhatsApp (Evolution), push (Firebase) e Chatwoot **se** você preencher as chaves

Sem essas chaves, o núcleo sobe do mesmo jeito: Postgres + app.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Postgres 17
- Docker Compose, pensado para o [Coolify](https://coolify.io)

## Requisitos

- Node.js 20+
- npm 10+
- Docker, para o Postgres local (ou um Postgres seu)

## Subir na sua máquina

1. Copie o exemplo de ambiente e preencha senhas e segredos:

```bash
cp .env.example .env
```

Gere os segredos com `openssl rand -hex 32`. `SESSION_SECRET` é obrigatório para o login. `PROFILE_ENCRYPTION_KEY` precisa de 64 caracteres hexadecimais. Use a mesma senha de `SERVICE_PASSWORD_64_APP` dentro de `DATABASE_URL`, e a de `SERVICE_PASSWORD_64_OWNER` dentro de `DATABASE_ADMIN_URL`.

2. Suba só o banco, na porta local `5432`:

```bash
docker compose -f docker-compose.coolify.yml -f docker-compose.local.yml up -d klieen-db
```

Se `SERVICE_PASSWORD_64_OWNER` estiver vazio, o container usa `local_owner_change_me`. Troque isso antes de qualquer uso que não seja a sua máquina.

3. Instale, aplique o schema e abra o app:

```bash
npm install
npm run db:bootstrap
npm run dev
```

Abra http://localhost:3000

O schema está em `db/migrations/`. O mapa das versões está em [`db/MIGRATIONS.md`](db/MIGRATIONS.md).

## Subir no Coolify

O arquivo que o Coolify encontra sozinho é [`docker-compose.yaml`](docker-compose.yaml) (o mesmo stack de [`docker-compose.coolify.yml`](docker-compose.coolify.yml)). O passo a passo está em [`docs/coolify-cutover.md`](docs/coolify-cutover.md). Resumo:

1. Crie o recurso como **Docker Compose**, não como Dockerfile. O pack Dockerfile sobe só a imagem e deixa Environment Variables vazio: Postgres, senha e URL não entram. No Compose, o Coolify lê `docker-compose.yaml` e já cria o banco `klieen-db` e as variáveis.
2. Deixe o Coolify gerar `SERVICE_PASSWORD_64_OWNER`, `SERVICE_PASSWORD_64_APP`, `SERVICE_HEX_32_PROFILE`, `SERVICE_PASSWORD_64_SESSION` e `SERVICE_PASSWORD_64_CRON`. O compose monta `DATABASE_URL` e `DATABASE_ADMIN_URL` com essas senhas.
3. Defina o domínio no serviço `app`, com a porta `:3000` (o proxy fala HTTPS por fora). Não publique domínio no `klieen-db`.
4. Ligue **Inject Build Args** antes do primeiro build, para `NEXT_PUBLIC_APP_URL` e `NEXT_PUBLIC_SITE_URL` entrarem na imagem.
5. Faça o deploy. O entrypoint aplica as migrations e sobe o Next.
6. Volumes: `pgdata` (Postgres) e `klieen_data` (arquivos em `/app/data`).

Asaas, Evolution, SMTP, Firebase e n8n ficam vazios até você decidir usar.

## Variáveis

| Variável | Função |
|---|---|
| `DATABASE_URL` | Conexão do app (`klieen_app`) |
| `DATABASE_ADMIN_URL` | Conexão de migration (`klieen_owner`) |
| `SESSION_SECRET` | Assinatura da sessão |
| `PROFILE_ENCRYPTION_KEY` | Cifra de campos clínicos e TOTP (64 hex) |
| `CRON_SECRET` | Autoriza os crons internos |
| `NEXT_PUBLIC_APP_URL` | URL pública da instância |
| `LEGAL_NAME`, `LEGAL_CNPJ`, `LEGAL_ADDRESS`, `LEGAL_SUPPORT_EMAIL` | Operador, nos termos e na privacidade |
| `SMTP_*` | E-mail de confirmação e convite |
| `ASAAS_*` | Cobrança, se você for usar |
| `EVOLUTION_*` | WhatsApp, se você for usar |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Push, com um projeto Firebase seu |
| `NEXT_PUBLIC_KLIEEN_COMMUNITY_URL` | Canal Conecta KS Club |
| `NEXT_PUBLIC_KLIEEN_REPO_URL` | Este repositório |

A lista comentada está em [`.env.example`](.env.example). Não existe arquivo `.env` neste repositório de propósito.

## LGPD

Quem hospeda define a base legal, o encarregado e o prazo de guarda dos dados dos pacientes. A ConectaKS não vê esse banco. Os termos e a política de privacidade que o app exibe leem `LEGAL_*`. Sem isso preenchido, as páginas avisam que a instância ainda não identificou o controlador.

## Rotas principais

- `/` — apresentação
- `/login`, `/register` — conta
- `/[slug]` — página pública de agendamento
- `/p/dashboard` e `/b/dashboard` — painéis
- `/admin` — administração da instância

## Scripts úteis

- `npm run dev` — desenvolvimento
- `npm run build` e `npm run start` — produção local
- `npm run db:bootstrap` — aplica migrations
- `npm run lint` — ESLint
- `npm run test:unit` — testes que não precisam de banco

## App Android

A pasta `mobile/` é o shell Capacitor. As URLs de produção **não** vêm prontas: defina `MOBILE_PROD_URL` e `MOBILE_DEV_URL` e rode o sync do flavor. Veja [`docs/mobile-app.md`](docs/mobile-app.md).

## O que ficou de fora de propósito

Dumps, fotos de clínicas, chaves, túnel de banco e notas internas de operação não entram neste código. Se você for republicar um fork, mantenha `.env`, `data/` e `backups/` fora do Git.

Como criar a imagem de capa do repositório no GitHub: [`docs/publicar-no-github.md`](docs/publicar-no-github.md).
