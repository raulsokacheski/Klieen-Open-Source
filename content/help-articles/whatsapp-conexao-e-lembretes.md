---
slug: whatsapp-conexao-e-lembretes
title: "WhatsApp: conexão, notificações e textos"
excerpt: Conecte o WhatsApp da clínica, ative lembretes e ajuste os textos das mensagens.
category: Notificações e Lembretes
---

A integração **WhatsApp** envia confirmações e lembretes aos pacientes (conforme o plano e as permissões da clínica).

## Onde configurar (painel B)

- Conexão: `/b/dashboard/integration`
- Notificações: `/b/dashboard/integration/whatsapp/notificacoes`
- Textos / templates: `/b/dashboard/integration/whatsapp/textos`

## Passo a passo

### 1. Conectar o WhatsApp

Em **Integrações → WhatsApp**, siga o fluxo de conexão do número da clínica. Aguarde o status conectado antes de testar mensagens.

### 2. Ativar notificações

Em **Notificações WhatsApp**, escolha quais eventos disparam mensagem (ex.: confirmação de agendamento, lembrete antecipado, avisos da agenda).

### 3. Ajustar textos

Em **Textos WhatsApp**, revise templates e personalizações. Mantenha linguagem clara e dados essenciais (data, hora, unidade).

### 4. Testar com um agendamento real ou de teste

Faça um fluxo completo e confira se a mensagem chega no número do paciente.

## Observações importantes

- A disponibilidade de WhatsApp / lembretes depende do **plano** contratado.
- Secretariado pode ter permissão só de leitura ou de edição, conforme a configuração.

## Problemas comuns

- **Não conecta:** verifique internet, QR/código de sessão e se outro dispositivo já usa a sessão.
- **Conectou, mas não envia:** confira se o evento está ligado em Notificações e se o paciente tem telefone válido com DDI/DDD.
