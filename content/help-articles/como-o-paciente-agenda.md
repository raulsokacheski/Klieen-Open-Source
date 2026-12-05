---
slug: como-o-paciente-agenda
title: Como o paciente agenda pela página pública
excerpt: Veja o fluxo completo que o paciente percorre no link público da clínica.
category: Primeiros Passos
---

O paciente agenda pelo **link público** da clínica (sua URL com o slug do negócio), sem precisar do painel interno.

## Onde fica o link

- Página pública: `https://seu-dominio/[slug]`
- Agenda: `https://seu-dominio/[slug]/schedule`
- No painel B, configure a página em **Perfil / Página pública** e compartilhe o link (também há atalho de **link de campanha**).

## Fluxo típico do paciente

### 1. Abrir a página da clínica

O paciente acessa o slug da clínica e vê a página no modelo **agenda** ou **landing** (site).

### 2. Iniciar o agendamento

Em **Agendar**, o fluxo costuma pedir, nesta ordem:

- Unidade (se houver mais de uma)
- Profissional
- Serviço
- Data e horário
- Dados de contato / identificação

### 3. Login, cadastro ou convidado

Dependendo da configuração, o paciente pode:

- Entrar com a conta KLIEEN
- Criar conta no meio do fluxo
- Seguir como convidado (quando permitido)

### 4. Confirmar a solicitação

Ao finalizar, a clínica recebe uma **solicitação de agendamento**. O profissional (ou a equipe) analisa em **Solicitações** no painel P (`/p/dashboard/requests`).

## O que a clínica precisa ter pronto

- Unidade salva
- Serviços cadastrados
- Profissional com serviços e horários vinculados
- Página pública ativa e link compartilhado

## Problemas comuns

- **Não aparecem horários:** o profissional ainda não tem horário semanal / serviços vinculados, ou o dia está bloqueado.
- **Paciente agenda, mas nada chega:** confira **Solicitações** no painel P e se as notificações WhatsApp estão ativas (quando o plano permitir).
