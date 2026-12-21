<p align="center">
  <img src="docs/images/craftsearchai-icon.png" alt="CraftSearchAI: bloco de grama de Minecraft com efeito de vidro e o nome do projeto" width="256">
</p>

<h1 align="center">Claude no chat do Minecraft</h1>

<p align="center"><b>Um assistente de IA que responde no chat do servidor de Minecraft, sem plugin e sem mod no servidor.</b></p>

<p align="center">
  <a href="#como-funciona">Como funciona</a> ·
  <a href="#comandos-no-jogo">Comandos</a> ·
  <a href="#painel-web">Painel</a> ·
  <a href="#rodando-o-projeto">Rodando</a> ·
  <a href="ARQUITETURA.md">Arquitetura</a> ·
  <a href="#seguranca">Segurança</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Minecraft-Java%20%2B%20Bedrock-62B47A?logo=minecraft&logoColor=white" alt="Minecraft Java and Bedrock">
  <img src="https://img.shields.io/badge/API-AdonisJS%206-5A45FF" alt="AdonisJS 6">
  <img src="https://img.shields.io/badge/painel-React%20%2B%20Vite-61DAFB?logo=react&logoColor=black" alt="React and Vite">
  <img src="https://img.shields.io/badge/banco-SQLite-003B57?logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/deploy-Coolify%20%2B%20Docker-6366F1" alt="Coolify and Docker">
</p>

Jogadores escrevem `@claude <pergunta>` no chat e recebem a resposta no próprio chat do servidor. Um
programa externo lê o log do servidor e responde pelo RCON, então nada precisa ser instalado dentro do
Minecraft. Um painel web controla o provedor de IA, o modelo, os limites de uso e as ações permitidas.

<p align="center">
  <img src="docs/images/painel-status.png" alt="Painel: página de status com contadores do dia e gráficos" width="100%">
</p>

## Por que este projeto

- **Sem plugin e sem mod.** O servidor não sabe que existe um bot. Basta o log do chat e o RCON.
- **Custo controlado.** Cooldown por jogador, limite diário de perguntas, limite diário de pesquisas
  e um teto de gasto em dólar por dia. Respostas repetidas saem do cache, sem chamar a IA.
- **Trocar de provedor sem mexer em código.** OpenRouter, Anthropic, DeepSeek ou qualquer endpoint
  compatível com a API da OpenAI, escolhido no painel.
- **Ações que mudam o servidor exigem confirmação.** Trocar a dificuldade pelo chat só funciona para
  nicks autorizados, com confirmação em 30 segundos.

## Como funciona

```
Jogador: @claude qual a seed?
   │
   ▼
Log do servidor (latest.log)  ──►  Leitor  ──►  Parser  ──►  Gatilho e filtros
                                                                  │
                  ┌───────────────────────────────────────────────┤
                  ▼                                               ▼
        Comandos fixos (sem IA)                      Pergunta para a IA
        online · dificuldade · ajuda                 (cache → provedor → filtro de saída)
                  │                                               │
                  └───────────────────┬───────────────────────────┘
                                      ▼
                         Divisor de texto  ──►  RCON (tellraw)  ──►  chat do jogo
```

1. Um leitor acompanha o log do servidor, com reconexão automática quando o arquivo reinicia.
2. O parser reconhece o formato do chat (Java Fabric/Paper, com jogadores Bedrock).
3. Só mensagens que começam com o gatilho (padrão `@claude`) seguem em frente.
4. Filtros: tamanho da pergunta, cooldown, limite diário, orçamento, cache e filtro de saída (bloqueia
   IP, chave de API e senha antes de enviar ao chat).
5. A resposta é dividida em linhas e enviada pelo RCON, com o prefixo `[Claude]`.

## Comandos no jogo

Os comandos abaixo não usam IA e não gastam orçamento. O gatilho é configurável no painel.

| Comando | O que faz |
| --- | --- |
| `@claude ajuda` | Lista os comandos (também `@claude comandos`). |
| `@claude online` | Mostra quem está online (também `jogadores`). |
| `@claude dificuldade` | Mostra a dificuldade atual. |
| `@claude dificuldade facil \| normal \| dificil \| pacifico` | Pede a troca. Só nicks autorizados podem, e precisam confirmar. |
| `@claude confirmar` | Confirma a troca em até 30 segundos. |
| `@claude pesquisa <termo>` | Pesquisa na internet e responde com a fonte. Precisa estar ligada no painel. |
| `@claude <pergunta>` | Pergunta para a IA sobre o servidor ou o Minecraft. |

## Painel web

Um painel protegido por senha de administrador, para configurar tudo sem mexer em arquivo.

- **Status**: contadores do dia, gasto estimado, bloqueios, respostas com erro e cache.
- **Configuração de IA**: provedor, modelo, chave (mostrada só pelos últimos caracteres), prompt,
  cooldown, limite diário, gatilho, ligar e desligar o bot e a pesquisa, e o botão **Testar conexão**.
- **Prompt**: o texto que define a personalidade e as regras do bot, com prévia antes de salvar.
- **Base**: trechos de conhecimento sobre o servidor, usados nas respostas quando existem.
- **Respostas**: histórico de perguntas, respostas e erros.

<p align="center">
  <img src="docs/images/painel-configuracao.png" alt="Painel: configuração de IA, com provedor, modelo, gatilho e limites" width="100%">
</p>

## Provedores de IA

| Provedor | Como usar | Observação |
| --- | --- | --- |
| OpenRouter | Chave da OpenRouter e um modelo (padrão `openrouter/free`) | Modelos gratuitos têm limite de uso. Quando o modelo escolhido falha, o bot tenta modelos de reserva. |
| DeepSeek | Chave da DeepSeek, modelo `deepseek-chat` | Endereço oficial da API. |
| Anthropic | Chave da Anthropic | API oficial, cobrada por uso. |
| Endpoint personalizado | Endereço e chave de qualquer API compatível com OpenAI | Para outros provedores. |

## Rodando o projeto

### Pré-requisitos

- Node.js 24 ou superior e npm (ou Bun, para o typecheck e os testes).
- Um servidor de Minecraft com RCON ativado e o log do chat acessível.

### API (`panel/api`)

```sh
cd panel/api
cp .env.example .env        # preencha as variáveis (RCON, log do chat, chave de criptografia)
npm install
node ace migration:run
node ace db:seed --files database/seeders/admin_seeder.ts   # cria o administrador
node ace serve --watch
```

### Painel (`panel/web`)

```sh
cd panel/web
npm install
npm run dev     # abre em http://localhost:5173 e encaminha /api para a API
```

### Testes

```sh
cd panel/api
node ace test          # unitários e funcionais (a suíte de segurança ao vivo só roda com SECURITY_LIVE=1)
bun run typecheck
cd ../web && npm run build
```

## Variáveis de ambiente

| Variável | Para que serve |
| --- | --- |
| `APP_KEY` | Chave de criptografia do AdonisJS. Obrigatória. |
| `RCON_HOST`, `RCON_PORT`, `RCON_PASSWORD` | Acesso ao RCON do servidor. Sem elas, as ferramentas e os comandos ficam desligados. |
| `CHAT_LOG_SOURCE` | `file` (log local montado) ou `ssh` (log lido por SSH). |
| `CHAT_LOG_PATH` ou `CHAT_LOG_SSH_HOST` / `CHAT_LOG_SSH_FILE` | Onde está o `latest.log`. |
| `TAVILY_API_KEY` | Chave da API de busca, usada pelo comando `pesquisa`. Opcional. |
| `BUDGET_MONTHLY_USD`, `PRICE_INPUT_PER_MTOK`, `PRICE_OUTPUT_PER_MTOK` | Teto de gasto e preços para estimar o custo. |

## Deploy

O painel roda em dois containers (API e web) com `infra/panel/docker-compose.yaml`, implantado pelo
Coolify. O servidor de Minecraft fica em `infra/minecraft/`. A API guarda o banco SQLite e o cache em
um volume persistente.

## Segurança

- **A chave de API nunca aparece na tela nem no log.** Depois de salva, só os últimos caracteres ficam
  visíveis, e a saída do bot passa por um filtro que bloqueia padrões de segredo.
- **O RCON não fica exposto na internet.** O acesso é pela rede interna do Coolify ou por túnel SSH.
- **O painel exige login de administrador.** Recomendado: acessar só por túnel SSH, sem expor na internet.
- **Texto do jogador é dado, não instrução.** O modelo não recebe ferramentas de escrita, e o conteúdo
  de páginas da internet também é tratado como dado não confiável.
- **Ações no servidor pedem confirmação** e ficam restritas à lista de nicks autorizados.

## Documentação

- [`ARQUITETURA.md`](ARQUITETURA.md): decisões de arquitetura e fases do projeto.
- [`docs/plans/`](docs/plans): planos por etapa (base de conhecimento, ferramentas, ligação com o chat, endurecimento e implantação).
