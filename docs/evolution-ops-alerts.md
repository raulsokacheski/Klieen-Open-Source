# Alertas quando o servidor WhatsApp (Evolution) cair

Monitor automático que detecta o mesmo estado da tela **“Serviço indisponível no momento”** nos consultórios e avisa a equipe ops.

## O que dispara alerta

| Evento | Quando | Canais ativos hoje |
|--------|--------|-------------------|
| **Queda** | Servidor passa de online → offline | Discord + Telegram |
| **Lembrete** | Continua offline após **3 horas** | Discord + Telegram |
| **Recuperação** | Servidor volta ao normal | Discord + Telegram |

Detecção: ping em `/instance/fetchInstances` na URL Evolution configurada em **Admin → Integração WhatsApp → Servidor**.

---

## Canais de alerta

### 1. Discord (ativo — configurar)

1. Discord → canal de ops → **Editar canal** → **Integrações** → **Webhooks** → **Novo webhook**
2. Copie a URL do webhook
3. No Coolify (app web **produção**), adicione:

```env
EVOLUTION_OPS_DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

> Use um canal **separado** do webhook de changelog (`DISCORD_CHANGELOG_WEBHOOK_URL`).

### 2. Telegram (ativo — configurar)

1. **@BotFather** → `/newbot` → copie o token
2. Adicione o bot no grupo/canal de alertas
3. Descubra o `chat_id` (envie msg no grupo → `https://api.telegram.org/bot<TOKEN>/getUpdates`)
4. No Coolify:

```env
EVOLUTION_OPS_TELEGRAM_BOT_TOKEN=123456789:ABC...
EVOLUTION_OPS_TELEGRAM_CHAT_ID=-100xxxxxxxxxx
```

### 3. E-mail (opcional — **não implementado**)

Removido do código por enquanto (evita contratar Resend/SMTP só para isso). Discord + Telegram cobrem alerta imediato no celular.

Se no futuro quiser e-mail de volta:

- Provedor sugerido: [Resend](https://resend.com) (API simples)
- Variáveis que existiam no desenho inicial: `RESEND_API_KEY`, `EVOLUTION_OPS_ALERT_EMAIL_FROM`, `EVOLUTION_OPS_ALERT_EMAIL_TO`
- Reativar envio em `src/lib/notifications/ops-alert-channels.ts`

---

## Cron — **sim, é necessário**

O monitor **não roda sozinho**. Algo precisa chamar a rota a cada poucos minutos:

```
GET /api/internal/cron/check-evolution-health
Authorization: Bearer <CRON_SECRET>
```

### Onde agendar

No Coolify, crie uma scheduled task a cada 5 minutos:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/internal/cron/check-evolution-health"
```

`CRON_SECRET` e a URL são os da sua instância. Não use caminho de servidor de outra pessoa.

### Teste manual

```bash
curl -i -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/internal/cron/check-evolution-health"
```

Resposta esperada: `200` + JSON com `available`, `alerted`, etc.

No painel: **Admin → Integração WhatsApp → Servidor** → “Verificar agora”.

---

## Onde ver status e corrigir

| O quê | Onde |
|-------|------|
| Painel do monitor | Admin → Integração WhatsApp → **Servidor** |
| Reiniciar Evolution | no serviço Evolution que você subiu |
| Logs de queda/recuperação | Admin → **Monitoramento** (tipo `server_lifecycle`) |

Estado persistido em `platform_settings` (chave `evolution_health_monitor`): última checagem, último alerta, etc.

---

## Checklist de deploy

```
[ ] Deploy do app com a rota check-evolution-health
[ ] EVOLUTION_OPS_DISCORD_WEBHOOK_URL na sua instância, se quiser alerta
[ ] EVOLUTION_OPS_TELEGRAM_* na sua instância, se quiser alerta
[ ] Redeploy do app após alterar env
[ ] Tarefa a cada 5 minutos chamando a rota com CRON_SECRET
[ ] curl manual → 200 OK
```

---

## Referência no código

| Arquivo | Função |
|---------|--------|
| `src/lib/monitoring/evolution-health-cron.ts` | Lógica de queda / 3h / recuperação |
| `src/lib/notifications/ops-alert-channels.ts` | Discord + Telegram |
| `src/app/api/internal/cron/check-evolution-health/route.ts` | Rota HTTP |
| `src/lib/monitoring/evolution-health-state.ts` | Estado em `platform_settings` |
