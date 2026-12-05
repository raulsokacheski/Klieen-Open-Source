---
slug: meus-pacientes
title: "Meus pacientes: cadastro, prontuário e unificação"
excerpt: Cadastre pacientes, abra prontuários e unifique cadastros duplicados por CPF.
category: Agendamentos
---

Em **Meus Pacientes** você gerencia o histórico clínico e de contato ligado ao profissional / negócio.

Caminho: `/p/dashboard/patients`

## O que dá para fazer

- Buscar e listar pacientes
- Cadastrar paciente manualmente
- Editar dados de contato e CPF
- Abrir prontuário / fichas clínicas
- Anotações e arquivos
- Unificar duplicados
- Ver histórico arquivado (quando aplicável)

## Passo a passo

### 1. Abrir Meus Pacientes

No painel P, vá em **Meus Pacientes**.

### 2. Cadastrar manualmente

Se a pessoa ainda não existe (veio por telefone, indicação etc.), use o cadastro manual com nome e telefone (e CPF quando possível).

### 3. Abrir o prontuário

Selecione o paciente e abra o prontuário / ficha conforme o schema clínico configurado no negócio (`/b/dashboard/records` no painel B).

### 4. Unificar duplicados

Se o mesmo paciente aparecer mais de uma vez (ex.: CPF repetido), use a unificação para juntar os registros e evitar histórico fragmentado.

### 5. Arquivo

Pacientes arquivados ficam em modo leitura no caminho de arquivo do profissional, quando a clínica usa soft-delete / arquivo.

## Problemas comuns

- **Não acho o paciente:** busque por nome, telefone ou CPF; ele pode estar em outro profissional do mesmo negócio.
- **Prontuário vazio ou sem ficha:** confira se o negócio configurou schemas de prontuário em **Records / Prontuários** no painel B.
