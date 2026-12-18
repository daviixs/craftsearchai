# Painel do bot (MVP)

Painel web para configurar a IA que responde `@claude` no chat do Minecraft.

- `api/`: AdonisJS 6 (starter kit `api`, login com access tokens, SQLite).
- `web/`: React + Vite + TypeScript.

Bun é usado para instalar pacotes e rodar o front. O AdonisJS **roda com Node** (a CLI `ace` falha com o runtime do Bun, erro `registerHooks`), então os comandos `ace` usam `node`.

## Primeira vez

```bash
# API
cd api
bun install
node ace migration:run

# Criar o administrador (troque pelos seus dados; a senha tem 8+ caracteres)
ADMIN_EMAIL=seu@email.com ADMIN_PASSWORD='sua-senha' \
  node ace db:seed --files database/seeders/admin_seeder.ts

# Web
cd ../web
bun install
```

## Rodar em desenvolvimento

```bash
# terminal 1
cd api && bun run dev         # API em http://localhost:3333

# terminal 2
cd web && bun run dev         # Painel em http://localhost:5173 (encaminha /api para a API)
```

## Testes

```bash
cd api && node ace test       # 6 testes funcionais
cd web && bun run build       # checagem de tipos e build
```

## O que o MVP faz

- **Login** com e-mail e senha (sem cadastro público).
- **Status**: provedor, modelo, se há chave, perguntas e erros de hoje.
- **Configuração de IA**: provedor (OpenRouter, Anthropic ou endpoint personalizado), modelo, instrução do sistema, limite de tokens, cooldown e limite diário. Botão **Testar conexão**.
- **Chave da API**: gravada cifrada com a `APP_KEY`. Depois de salva, só aparece a versão mascarada (`••••ab12`).
- **Respostas**: histórico paginado e campo para testar uma pergunta sem enviar nada ao chat.

## Ainda não faz (próximas etapas)

- Ligar ao listener (`../listener`) para responder `@claude` de verdade no chat.
- Regras de cooldown e limite diário sendo aplicadas (hoje os campos são salvos, mas ainda não bloqueiam nada).
- Lista de jogadores permitidos e bloqueio por jogador.
- Gasto estimado em reais.

## Observações

- `APP_KEY` está em `api/.env`, que não vai para o git. Se ela mudar, as chaves salvas deixam de funcionar.
- Os nomes de modelo padrão (ex.: `anthropic/claude-haiku-5-5` no OpenRouter) precisam ser conferidos na lista do provedor antes de usar.
