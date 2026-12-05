# Política de exclusão: soft delete vs hard delete (KLIEEN / agenda-app)

Documento de política e inventário do estado atual: onde há **hard delete** vs **desativação** (`is_active`), efeitos das FKs no Supabase e recomendações por tipo de dado (incluindo exceção para mídia).

**Nota terminológica:** “hard reset” aqui não se confunde com exclusão de dados; quando falamos em **hard delete** queremos dizer **remoção física da linha** no PostgreSQL (`DELETE`).

**Fontes:** código em `src/lib/actions/`, FKs em `db/migrations/` (principalmente `001_baseline_schema.sql`). Em **2026-05**, foi executado `list_tables` (verbose) no MCP **user-supabase** contra o projeto ligado: **nenhuma coluna `deleted_at` / `archived_at`** apareceu nas tabelas `public` inspecionadas; o schema remoto está **consistente** com as migrações locais para entidades verificadas (ex.: `professional_schedules.fortnight_phase`, `business_professionals.fortnight_anchor_date`).

---

## 1. Estado atual do sistema (resumo executivo)

| Área | Comportamento predominante |
|------|---------------------------|
| Colunas tipo `deleted_at` / `archived_at` | **Ausentes** no schema `public` remoto (MCP) e nas migrações pesquisadas — o padrão **não** é soft delete global. |
| “Desligar da UI” | Várias entidades têm **`is_active`** (serviço, profissional, unidade, schema de prontuário, etc.) — é **ocultação operacional**, não exclusão lógica com restauração formal. |
| Ações que chamam `.delete()` no Supabase | Hard delete explícito em serviços, unidades, profissionais, pacientes manuais, prontuário, blocos/agenda de negócio, landing, integrações, tickets, artigos de ajuda, vínculos `professional_services`, etc. |
| Agendamentos (`booking_requests`) | **Não** há fluxo óbvio de `.from('booking_requests').delete()` nas actions — o histórico tende a permanecer **enquanto** o negócio existir. |
| Exclusão de negócio / conta | **Hard delete forte:** `deleteCurrentBusiness` remove `businesses`; `deleteAccount` usa `admin.auth.admin.deleteUser`, com cascata a partir de `auth.users` conforme FKs. |

### Efeitos importantes das FKs (banco)

- **`businesses` apagado:** várias tabelas filhas em **`ON DELETE CASCADE`** — inclui **`booking_requests`** → **todo o histórico de agendamentos do negócio é removido junto** (irreversível sem backup externo).
- **`business_professionals` apagado:** em `booking_requests`, FK **`ON DELETE SET NULL`** em `professional_id` → pedidos **permanecem**, mas **perdem o vínculo** com o profissional.
- **`business_locations` apagado:** `location_id` em agendamentos e horários → **`SET NULL`** (a linha do pedido permanece; o vínculo com a unidade pode sumir).
- **`business_services` apagado:** `booking_requests.service_id` → **`SET NULL`**; `professional_services` → **CASCADE** (vínculos profissional–serviço são apagados).

```mermaid
flowchart LR
  subgraph hardCascade [Hard delete em cascata]
    Biz[businesses DELETE]
    Biz --> BR[booking_requests CASCADE]
    Biz --> Many[outras tabelas CASCADE]
  end
  subgraph softRefs [Hard delete com sobrevivência do pedido]
    Prof[business_professionals DELETE]
    Prof --> BRset["booking_requests professional_id SET NULL"]
    Loc[business_locations DELETE]
    Loc --> LocSet["booking_requests location_id SET NULL"]
  end
```

---

## 2. Matriz recomendada: soft delete vs hard delete

**Legenda:** **Soft** = `deleted_at` / `archived_at` + auditoria; ou política de **anonimização**. **Hard** = `DELETE` físico aceitável após regras claras.

### 2.1 Priorizar soft delete (ou não apagar linha sem política)

| Entidade / dado | Por quê |
|-----------------|--------|
| **`booking_requests`** | Histórico operacional, métricas, LGPD (anonimizar vs apagar); no app é tratado mais por **status** que por delete. |
| **`businesses` (conta do cliente)** | Apagar negócio hoje **casca** pedidos e muito mais — **irreversível**. Preferível **suspender / conta inativa** + exportação antes de purge. |
| **`business_professionals`** | Já existe toggle `is_active`; delete físico **quebra vínculo** nos pedidos (`SET NULL`). Soft delete preserva relatórios e integridade. |
| **`business_locations`** | Já há `is_active`; exclusão física zera `location_id` nos pedidos. Preferir **desativar** ou soft delete com nome preservado em snapshots (`location_name`). |
| **`business_services`** | Pedidos guardam `service_name` em texto, mas delete físico limpa `service_id`; soft delete reduz referências órfãs na operação. |
| **Prontuário / `patient_*` / evoluções** | Dados sensíveis — cruzar **retenção legal**, consentimento e anonimização; hard delete em massa sem política é arriscado. |
| **`manual_patients`** | Identificadores de paciente — alinhar com LGPD (anonimizar telefone/nome vs remover). |

### 2.2 Hard delete aceitável (ou alinhado ao custo)

| Caso | Por quê |
|------|--------|
| **Objetos em Storage** (imagens/vídeos de serviço, avatar, galeria, anexos grandes) | Liberar espaço; **hard delete no bucket** + referência nula na linha, se o produto aceitar irreversibilidade. |
| **`professional_schedules` — replace ao salvar** | Reescrita de grade; hard delete de linhas antigas é normal. |
| **`professional_services` — replace ao salvar** | Substituição de vínculos; mesmo raciocínio. |
| **Tokens / integrações** (`business_evolution_integrations`, etc.) | Dados sensíveis — remover ao revogar é desejável. |
| **Tickets internos / anexos de suporte** | Hard delete após SLA de retenção, se não houver obrigação de arquivo longo (definir por política interna). |
| **`deleteAccount` (usuário auth)** | Alinha-se ao direito ao esquecimento — **documentar** o que some (incluindo cascatas em `public`). |

### 2.3 Casos híbridos

| Caso | Sugestão |
|------|----------|
| **Encerramento pedido pelo cliente** | Marcar conta como encerrada, **exportar dados**, job tardio de **purge** (hard delete) após prazo — não usar o mesmo fluxo do “excluir profissional” do dia a dia. |
| **Mídia grande** | Política separada: lifecycle no Storage (TTL, job), sem apagar necessariamente a linha histórica do atendimento. |

---

## 3. Implementação futura de soft delete (checklist técnico)

Quando forem implementar soft delete de verdade, usar esta lista (não substitui revisão de LGPD nem decisão de produto):

1. **Schema:** `deleted_at timestamptz NULL` (ou `status = archived`) nas tabelas elegíveis; índices únicos parciais `WHERE deleted_at IS NULL` (slug, etc.).
2. **Queries:** listagens públicas e dashboards filtram apenas registros **vivos**; área admin opcional para lixeira/restauração.
3. **RLS:** políticas atualizadas para não expor linhas apagadas ao escopo errado.
4. **Actions:** substituir gradualmente `.delete()` por `update({ deleted_at: now() })` onde a matriz da secção 2 pedir soft delete — ordem sugerida: **profissional → unidade → serviço** antes de alterar **`businesses`**.
5. **Conta / negócio:** qualquer mudança em `deleteCurrentBusiness` / `deleteAccount` deve ser **explicitamente** testada contra FKs `CASCADE` (perda de `booking_requests`, prontuários, etc.).

---

## 4. Referências rápidas no repositório

- Actions com `.delete()` (entre outras): `src/lib/actions/services.ts`, `locations.ts`, `professionals.ts`, `business.ts`, `patient-records.ts`, `prontuario.ts`, `schedule.ts`, `schedule-blocks.ts`, `tickets.ts`, `landingGallery.ts`, `landingVideos.ts`, `integrations.ts`, `help-articles.ts`, `user-person-profiles.ts`.
- Exclusão de negócio e conta: `deleteCurrentBusiness`, `deleteAccount` em `src/lib/actions/business.ts`.
- FKs `ON DELETE`: `db/migrations/001_baseline_schema.sql` (constraints `booking_requests_*`, `businesses`, profissionais, serviços, locais).
