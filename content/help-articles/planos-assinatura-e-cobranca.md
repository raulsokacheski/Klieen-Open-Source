---
slug: planos-assinatura-e-cobranca
title: Planos, assinatura, upgrade e histórico
excerpt: Compare planos, assine ou altere a assinatura e acompanhe cobranças na conta.
category: Pagamentos e Planos
---

Planos e cobrança da plataforma KLIEEN ficam na **conta do usuário**, não dentro da agenda clínica.

## Caminhos principais

- Comparar planos: `/planos`
- Assinar / checkout: `/assinar/[plano]`
- Gerenciar plano: `/settings/plano`
- Histórico de cobranças: `/settings/plano/historico`

## Passo a passo

### 1. Ver os planos

Abra `/planos` e compare limites (profissionais, secretariado, WhatsApp, relatórios etc.).

### 2. Assinar

Escolha o plano e siga o checkout em `/assinar/...`. O pagamento é processado pelo provedor de cobrança (cartão ou PIX, conforme disponível).

### 3. Ver o plano ativo

Em **Configurações → Plano** (`/settings/plano`), confira status da assinatura, próximo ciclo e opções de alteração.

### 4. Upgrade, downgrade ou cancelamento

- **Upgrade:** geralmente aplica o novo plano após confirmação do pagamento.
- **Downgrade:** pode ficar **agendado** para o próximo ciclo.
- **Cancelamento:** encerra a renovação conforme as regras exibidas na tela.

### 5. Histórico

Em `/settings/plano/historico`, acompanhe cobranças e status de pagamento.

## Problemas comuns

- **Paguei e o plano não mudou:** aguarde a confirmação do pagamento (webhook) e atualize a página; se persistir, fale com o suporte.
- **Recurso sumiu do menu:** o recurso pode depender do plano atual — confira `/settings/plano` e a tabela de planos.
