# Deploy no Coolify

Guia para subir a sua instância do Klieen. Compose: `docker-compose.yaml` (o Coolify acha esse nome sozinho; `docker-compose.coolify.yml` é o mesmo stack). Sobe `app` + `klieen-db`. Na máquina local, a porta do Postgres vem de `docker-compose.local.yml`. O pack Dockerfile não lê esse compose: o painel fica sem Postgres e sem as senhas geradas.

**Não** commite `.env`. **Não** aponte o banco para um Postgres de outra pessoa.

---

## 0. Passos finais — Deploy no Coolify (ordem)

### Git / branch

| Campo | Valor |
|---|---|
| Repositório | este Git |
| Branch | a branch que você publicou (`main` ou `master`) |
| Base Directory | `/` |
| Docker Compose Location | **`/docker-compose.yaml`** (padrão) ou `/docker-compose.coolify.yml` |

- Pack: **Docker Compose** (não “Dockerfile” sozinho; não “Empty”).
- Raw Compose Deployment **desligado**; Connect To Predefined Network **desligado** (salvo necessidade futura).
- Custom Build Command e Custom Start Command **vazios** (senão o entrypoint/bootstrap não roda).
- **Inject Build Args** ligado (para `NEXT_PUBLIC_*` e demais `ARG` do `Dockerfile`).

### Env (magic vars — Coolify preenche sozinho)

Ao carregar o compose (padrão Chatwoot/sobrinho), o Coolify **gera** e lista em **Environment Variables**:

| Magic / destino | O que vira |
|---|---|
| `SERVICE_FQDN_APP_3000` + `SERVICE_URL_APP` | Domínio Traefik → `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_SITE_URL` |
| `SERVICE_PASSWORD_64_OWNER` / `_APP` | Senhas Postgres; compose monta `DATABASE_URL` / `DATABASE_ADMIN_URL` |
| `SERVICE_HEX_32_PROFILE` → `PROFILE_ENCRYPTION_KEY` | 64 hex (AES clínico) |
| `SERVICE_PASSWORD_64_SESSION` → `SESSION_SECRET` | HMAC sessão |
| `SERVICE_PASSWORD_64_CRON` → `CRON_SECRET` | Auth dos crons internos |

Opcionais (`ASAAS_*`, `EVOLUTION_*`, Chatwoot, n8n, Firebase, `ADMIN_SENHA_EXTRA`) já vêm no compose com `${VAR:-}` — **aparecem vazias**; preencha só se for testar. **Não** `SUPABASE_*`. **Não** `REDIS_URL`.

1. Defina o domínio no serviço `app` (`https://seu-dominio:3000`) **antes** do 1º build (NEXT_PUBLIC_* entra no build).
2. **Inject Build Args** ligado.
3. Confira Environment Variables: senhas/hashes preenchidos; opcionais vazios ok.

### Volumes (persistência)

| Volume | Montagem | Conteúdo |
|---|---|---|
| `pgdata` | `/var/lib/postgresql/data` em `klieen-db` | Postgres |
| `klieen_data` | `/app/data` em `app` (`KLIEEN_DATA_DIR`) | business-assets, patient-records, support-attachments |

### Domínio

- Domínio **só** no serviço `app`, terminando em **`:3000`** (porta do container; Traefik).
- **Não** publicar domínio/porta em `klieen-db`.

### Ordem do Deploy (um clique)

1. **Deploy** uma vez (builda `app` + sobe `klieen-db` juntos).
2. `klieen-db` healthy (`pg_isready`).
3. `app` roda `docker-entrypoint.sh` → `bootstrap-db.mjs` (role + `db/migrations`) → `npm run start`.
4. Log esperado (1ª vez): `bootstrap-db: role klieen_app pronto, schema N novo(s) de M`.
5. Boots seguintes: `schema 0 novo(s) de M`.
6. Smoke: cadastro/login, upload em business-assets, agenda.

---

## 1. O que sobe

| Peça | Origem | Persistência |
|---|---|---|
| Postgres 17 (`klieen-db`) | imagem `postgres:17-alpine` | volume `pgdata` |
| Next (`app`) | build do `Dockerfile` | — |
| Arquivos (`KLIEEN_DATA_DIR=/app/data`) | disco no container | volume `klieen_data` → `/app/data` |

Fluxo de boot do `app` (`scripts/docker-entrypoint.sh`):

1. Espera o Postgres saudável (`depends_on` + healthcheck `pg_isready`).
2. Garante subpastas em `/app/data` (best-effort).
3. Roda `node /app/scripts/bootstrap-db.mjs` (role `klieen_app` + `db/migrations` via `install-full-schema.mjs`).
4. `exec npm run start` (porta 3000; `expose` + healthcheck HTTP no compose).

Bootstrap é idempotente.

---

## 2. Variáveis de ambiente (detalhe)

Definir **só no painel Coolify**. Nunca no git. Ver tabela da §0 para o mínimo do 1º Deploy.

### Banco e boot (compose já monta URLs)

| Nome | Para que serve |
|---|---|
| `SERVICE_PASSWORD_64_OWNER` | Senha `klieen_owner` → `DATABASE_ADMIN_URL` |
| `SERVICE_PASSWORD_64_APP` | Senha `klieen_app` → `DATABASE_URL` |
| `POSTGRES_HOST` | Host na rede do compose (`klieen-db`) |
| `POSTGRES_PORT` | `5432` |
| `POSTGRES_DB` | `klieen` |
| `POSTGRES_USER_OWNER` / `POSTGRES_USER_APP` | Roles |
| `DATABASE_URL` / `DATABASE_ADMIN_URL` | Montadas pelo compose |
| `KLIEEN_DATA_DIR` | `/app/data` |

### App / URL / clínico / sessão

Gerados pelo Coolify via magic vars do compose (ver §0). Domínio no `app` antes do 1º build.

### Opcionais / adiadas

Asaas, Evolution, Chatwoot, n8n, Firebase, `ADMIN_SENHA_EXTRA` — já no compose vazias (`${VAR:-}`). **Não** `REDIS_URL`. **Não** `SUPABASE_*` Cloud.

---

## 3. Persistência

Dois volumes nomeados. Eles sobrevivem a um recreate do container.

| Volume | Uso |
|---|---|
| `pgdata` | dados do Postgres |
| `klieen_data` | arquivos em `/app/data` |
| healthcheck + `depends_on: service_healthy` + `restart: unless-stopped` | o app só sobe com o banco saudável |
| Entrypoint | `docker-entrypoint.sh` → `bootstrap-db.mjs` |

### Checklist de persistência

- [ ] Volumes `pgdata` + `klieen_data` criados após o 1º Deploy
- [ ] `KLIEEN_DATA_DIR=/app/data` presente
- [ ] Runtime `USER node`; se EACCES no volume novo, ajustar ownership para UID `node` (não subir como root)
- [ ] **Não** `docker volume rm` sem confirmação
- [ ] Após recreate do `app`, mídia antiga ainda em `/api/media/...`

---

## 4. Bootstrap de schema

```text
sh /app/scripts/docker-entrypoint.sh
  → node /app/scripts/bootstrap-db.mjs
  → npm run start
```

Migrations vão **dentro da imagem** (`COPY db/migrations` no `Dockerfile`).

Conferência opcional:

```bash
docker exec -it <container-klieen-db> psql -U klieen_owner -d klieen -c "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('klieen_owner','klieen_app');"
```

Esperado: `klieen_app` com `rolsuper = f` e `rolbypassrls = f`.

Local: `npm run db:bootstrap` com env no `.env.local` (fora do git).

### SMTP

Só ligue quando for enviar e-mail de verdade. Use um servidor seu:

```text
KLIEEN_EMAIL_MODE=smtp
SMTP_HOST=smtp.seudominio.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=noreply@seudominio.com
SMTP_PASS=...
SMTP_FROM="Klieen <noreply@seudominio.com>"
NEXT_PUBLIC_SITE_URL=https://seu-host-publico
```

Alternativa de porta: `SMTP_PORT=587` + `SMTP_SECURE=false`. Com isso, cadastro exige confirmação por e-mail; convite Auth e reset usam os HTML em `docs/email-templates/`.

---

## 5. O que NÃO fazer

- **Não** copiar banco de outra instância para esta sem saber o que está importando.
- **Não** apontar URLs ou o Postgres para um projeto Supabase Cloud.
- **Não** commitar `.env` nem colar segredo no Git.
- **Não** publicar porta ou domínio em `klieen-db`.
- **Não** ligar SMTP, Evolution ou Asaas com chave real antes de o domínio e o TLS estarem certos.
- **Não** apagar os volumes `pgdata` e `klieen_data` sem ter backup.
- **Não** usar Compose vazio (YAML colado no painel). A fonte é este Git.

---

## 6. Checklist rápido (recurso novo)

- [ ] Branch publicada, Compose Location **`/docker-compose.coolify.yml`**
- [ ] RAM livre (Postgres ~1 GB; build Next pico ~3 GB)
- [ ] `SERVICE_PASSWORD_64_OWNER` + `SERVICE_PASSWORD_64_APP` preenchidas
- [ ] `NEXT_PUBLIC_*` = o domínio desta instância; Inject Build Args ligado
- [ ] `PROFILE_ENCRYPTION_KEY` + `SESSION_SECRET` (recomendado)
- [ ] Domínio só no `app` com `:3000`
- [ ] Volumes `pgdata` + `klieen_data` ok
- [ ] Log bootstrap ok; Custom Start Command vazio
- [ ] SMTP / Asaas / WhatsApp desligados
