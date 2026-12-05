# Publicar este projeto no GitHub

Use este texto quando criar o repositório. A pasta `opensource` já é um Git local (`master`), sem remote. Não rode `git init` de novo. O histórico local é um único commit, pronto para o primeiro push.

## Descrição do repositório

Cole em **About → Description** (até 350 caracteres):

```text
Klieen by ConectaKS — agenda, página do consultório, prontuário e lembretes para quem hospeda a própria instância. Next.js, Postgres e Docker/Coolify. Licença MIT.
```

**Website:** deixe em branco até a instância de demonstração existir, ou aponte para o canal Conecta KS Club quando a URL estiver definida.

**Tópicos sugeridos:** `nextjs`, `postgres`, `docker`, `coolify`, `agenda`, `self-hosted`, `lgpd`, `typescript`.

## About completo (para o README social / release)

Klieen é um sistema de agenda para consultórios e clínicas. Cada pessoa sobe a própria instância (Postgres + app), com página pública de agendamento, painel, prontuário e integrações opcionais (e-mail, Asaas, WhatsApp, push). O código é da ConectaKS, licença MIT. Quem hospeda é o controlador dos dados dos pacientes.

## Imagem do repositório (social preview)

O GitHub mostra essa imagem em links compartilhados (YouTube, WhatsApp, redes).

1. Gere um PNG ou GIF de **1280×640** pixels (menos de 1 MB). Fundo escuro, logo KLIEEN, a linha "by ConectaKS" e a frase "código aberto · MIT" cabem bem.
2. No repositório: **Settings → General**.
3. Em **Social preview**, clique em **Edit** e envie o arquivo.
4. A imagem não fica no Git. Ela só existe nas configurações do repositório.

Para a imagem aparecer também no README:

1. Salve o arquivo em `docs/github-social.png` (ou `.github/social-preview.png`).
2. No topo do `README.md`, acrescente:

```md
![Klieen by ConectaKS](docs/github-social.png)
```

3. Faça commit dessa imagem junto com o README.

O app já pode gerar Open Graph da página inicial pelo Next (`opengraph-image`). Isso é a imagem do **site**, não a do card do GitHub. As duas são independentes.

## Primeiro push

Nome sugerido do repositório: `klieen`.

```bash
git remote add origin <url-do-repositorio>
git branch -M main
git push -u origin main
```

Antes do push, confira de novo que não existe `.env`, pasta `data/` com arquivo de cliente, nem dump em `backups/`.
