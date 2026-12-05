# ngrok — desenvolvimento local com Asaas (KLIEEN)

Este guia explica como instalar e configurar o **ngrok** em um computador novo para continuar o desenvolvimento do billing Asaas localmente.

## Por que precisa do ngrok?

O Asaas só consegue chamar URLs **públicas HTTPS**. Em `localhost:3000` isso não funciona diretamente. O ngrok cria um túnel:

```
Internet (Asaas)  →  https://xxxx.ngrok-free.app  →  localhost:3000
```

Usamos o ngrok para duas coisas em dev:

| Caso | O que precisa |
|------|----------------|
| **Webhooks** (pagamento confirmado, inadimplência, cancelamento) | Túnel apontando para `/api/webhooks/asaas` |
| **Checkout com cartão** (callbacks HTTPS) | Variável `ASAAS_CHECKOUT_CALLBACK_BASE_URL` com a URL do ngrok |

> **PIX em dev** funciona sem ngrok na maioria dos fluxos. **Cartão de crédito** exige URL HTTPS pública.

---

## Pré-requisitos do projeto

1. Repositório clonado e dependências instaladas: `npm install`
2. Arquivo `.env` configurado (copie do outro computador ou do time — **não vai no git**)
3. App rodando: `npm run dev` (porta **3000** por padrão)

Variáveis Asaas relevantes no `.env`:

```env
ASAAS_API_KEY=\$aact_hmlg_...
ASAAS_API_URL=https://api-sandbox.asaas.com/v3
ASAAS_WEBHOOK_TOKEN=seu_token_secreto_aqui

# Opcional — só necessário para checkout com cartão em dev:
# ASAAS_CHECKOUT_CALLBACK_BASE_URL=https://SEU_SUBDOMINIO.ngrok-free.app
```

> A chave Asaas começa com `$`. No `.env`, escape com `\$` para o dotenv não esvaziar o valor.

---

## 1. Criar conta ngrok (grátis)

1. Acesse https://dashboard.ngrok.com/signup
2. Faça login
3. Copie seu **Authtoken** em: https://dashboard.ngrok.com/get-started/your-authtoken

---

## 2. Instalar o ngrok

### Windows (recomendado — winget)

Abra **PowerShell** ou **Terminal** como usuário normal:

```powershell
winget install Ngrok.Ngrok
```

**Importante:** feche e reabra o terminal (ou reinicie o Cursor/VS Code) para o `PATH` atualizar.

Verifique:

```powershell
ngrok version
```

Se o comando não for encontrado, use o caminho completo:

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" version
```

### macOS (Homebrew)

```bash
brew install ngrok/ngrok/ngrok
ngrok version
```

### Linux

Baixe em https://ngrok.com/download ou use o gerenciador da sua distro. Depois:

```bash
ngrok version
```

---

## 3. Atualizar o ngrok (se necessário)

O `winget` às vezes instala uma versão antiga. O projeto exige **ngrok ~3.20+**.

```powershell
# Windows
ngrok update
# ou
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" update
```

```bash
# macOS / Linux
ngrok update
```

Se aparecer erro `ERR_NGROK_121` ou `is too old`, atualize antes de continuar.

---

## 4. Configurar o authtoken (uma vez por máquina)

Substitua `SEU_TOKEN` pelo token do dashboard:

```powershell
ngrok config add-authtoken SEU_TOKEN
```

Se `ngrok` não estiver no PATH (Windows):

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" config add-authtoken SEU_TOKEN
```

Erro comum: `ERR_NGROK_4018` → authtoken ausente ou inválido. Repita este passo.

---

## 5. Subir o túnel (fluxo diário)

Abra **dois terminais** na pasta do projeto:

**Terminal 1 — app Next.js:**

```bash
npm run dev
```

**Terminal 2 — túnel ngrok:**

```bash
ngrok http 3000
```

O ngrok imprime uma URL `https://….ngrok-free.app`. No Asaas Sandbox → Integrações → Webhooks, cadastre:

- URL: `https://….ngrok-free.app/api/webhooks/asaas`
- Auth: o mesmo valor de `ASAAS_WEBHOOK_TOKEN` no `.env`

O painel local fica em http://127.0.0.1:4040.

### Porta diferente de 3000

```bash
ngrok http 3001
```

---

## 6. Configurar webhook no Asaas Sandbox

1. Acesse https://sandbox.asaas.com (conta sandbox)
2. **Integrações → Webhooks → Adicionar**
3. Preencha:

| Campo | Valor |
|-------|--------|
| **URL** | `https://SEU_SUBDOMINIO.ngrok-free.app/api/webhooks/asaas` (copie do terminal) |
| **Authentication Token** | **Exatamente** o mesmo valor de `ASAAS_WEBHOOK_TOKEN` no `.env` |
| **Eventos** | `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED` |

O Asaas envia o token no header `asaas-access-token`.

> A URL do ngrok **muda** a cada execução (plano gratuito), exceto se você reservar um domínio fixo no plano pago. Sempre que reiniciar o túnel, **atualize a URL no painel Asaas**.

---

## 7. Checkout com cartão em dev (opcional)

Cartão exige callback HTTPS. Depois de subir o túnel, adicione no `.env`:

```env
ASAAS_CHECKOUT_CALLBACK_BASE_URL=https://SEU_SUBDOMINIO.ngrok-free.app
```

Reinicie `npm run dev` para carregar a variável. Sem isso, PIX continua funcionando; cartão mostra erro pedindo URL pública.

---

## 8. Testar sem ngrok (alternativa)

Para simular um webhook localmente, sem túnel:

```bash
node scripts/simulate-asaas-checkout.mjs
```

Útil para debug rápido; não substitui o fluxo real do Asaas chamando sua máquina.

---

## Solução de problemas

| Sintoma | Causa provável | Solução |
|---------|----------------|---------|
| `ngrok não encontrado` | PATH não atualizado após instalação | Feche/reabra o terminal; use caminho completo ou `$env:NGROK` |
| `ERR_NGROK_4018` | Authtoken não configurado | `ngrok config add-authtoken SEU_TOKEN` |
| `ERR_NGROK_121` / `is too old` | Versão antiga | `ngrok update` ou download em ngrok.com |
| Webhook 401 no app | Token diferente entre Asaas e `.env` | Igualar `ASAAS_WEBHOOK_TOKEN` e o token do painel |
| Webhook não chega | Túnel ou `npm run dev` parados | Subir os dois terminais; conferir URL no painel Asaas |
| URL ngrok mudou | Plano gratuito gera subdomínio novo | Atualizar URL no painel Asaas |
| Cartão falha em dev | Sem HTTPS público | Definir `ASAAS_CHECKOUT_CALLBACK_BASE_URL` com URL do ngrok |

Painel de inspeção: http://127.0.0.1:4040 — mostra cada request que passou pelo túnel.

---

## Checklist — computador novo

- [ ] `npm install` no projeto
- [ ] `.env` copiado/configurado (com `ASAAS_*`)
- [ ] Conta ngrok + authtoken configurado
- [ ] `ngrok version` ≥ 3.20
- [ ] `npm run dev` rodando
- [ ] `ngrok http 3000` rodando
- [ ] Webhook cadastrado no Asaas Sandbox com URL e token corretos
- [ ] (Opcional) `ASAAS_CHECKOUT_CALLBACK_BASE_URL` para cartão

---

## Referências

- Rota webhook: `src/app/api/webhooks/asaas/route.ts`
- Doc Asaas webhooks: https://docs.asaas.com/docs/webhooks-3
- Dashboard ngrok: https://dashboard.ngrok.com
