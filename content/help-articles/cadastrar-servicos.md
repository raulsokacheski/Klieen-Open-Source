---
slug: cadastrar-servicos
title: Como cadastrar serviços, duração e preços
excerpt: Crie o catálogo de atendimentos da clínica com nome, duração e valor.
category: Serviços e Profissionais
---

Os **serviços** são os tipos de consulta ou procedimento que o paciente escolhe ao agendar.

Caminho: `/b/dashboard/services`

## Passo a passo

### 1. Abrir Serviços

No painel do negócio, vá em **Serviços**.

### 2. Criar um serviço

Informe pelo menos:

- **Nome** (ex.: Consulta optométrica)
- **Duração** em minutos (a grade da agenda trabalha em intervalos de 15 minutos)
- **Preço** (quando aplicável)

Salve o serviço.

### 3. Vincular a profissionais e unidades

O serviço só aparece na agenda pública se estiver associado ao profissional (e à unidade, quando a clínica tiver mais de uma).

Faça isso na gestão do profissional em **Agenda e prontuário** (`/b/dashboard/professionals/agenda-e-prontuario`).

### 4. Revisar no link público

Abra a página pública e confirme se o serviço entra no fluxo de agendamento.

## Boas práticas

- Separe consulta e retorno se tiverem duração ou preço diferentes.
- Evite nomes genéricos demais (“Atendimento 1”) — o paciente vê esse nome.

## Problemas comuns

- **Serviço cadastrado não aparece para o paciente:** falta vínculo com o profissional ou a unidade.
- **Horários “estranhos”:** confira se a duração do serviço cabe nos horários semanais do profissional.
