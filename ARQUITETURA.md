# Claude no chat do Minecraft (sem plugins nem mods)

## Objetivo

Quando um jogador escrever no chat um comando de pergunta, o Claude responde no chat do servidor. Nada é instalado dentro do servidor Minecraft: um programa externo lê o log do chat e responde pelo RCON.

## Gatilho: `@claude`

Você escolheu `@claude <pergunta>`. Ele vai como chat normal e aparece no log, então funciona sem plugin.

Obs.: `/ask` não funciona sem plugin, porque no Minecraft uma mensagem que começa com `/` é tratada como comando e não aparece no log de chat.

## Fluxo

```
Jogador digita no chat: @claude qual a seed?
        │
        ▼
Log do servidor (latest.log) recebe a linha de chat
        │
        ▼
[1] Leitor de log  ──► [2] Parser ──► [3] Gatilho (@claude) ──► [4] Filtros
                                                                 │
                                                                 ▼
                                    [5] Cliente Claude (Messages API)
                                                                 │
                                                                 ▼
                                    [6] Divisor de texto (limite do chat)
                                                                 │
                                                                 ▼
                                    [7] Envio pelo RCON (tellraw/say)
```

## Componentes

1. **Leitor de log.** Acompanha `latest.log` do servidor a partir do volume (`/var/lib/docker/volumes/b7i8zng61mbmrjii4ymn8k7w-mc-data/_data/logs/latest.log`) ou via `docker logs -f`. Precisa tratar rotação do arquivo, quando o log começa de novo.
2. **Parser.** Extrai nome e mensagem. Formato típico: `[HH:MM:SS INFO]: [Not Secure] <Nome> mensagem`. Jogadores Bedrock aparecem com `.` na frente (ex.: `.IagoVFDM3`), então a regex precisa aceitar esse caractere.
3. **Gatilho.** Só processa mensagens que contêm `@claude ` seguido da pergunta. Descarta mensagens do próprio bot para não entrar em loop.
4. **Filtros de segurança.**
   - Limite de tamanho da pergunta (ex.: 200 caracteres).
   - Cooldown por jogador (ex.: 1 pergunta a cada 30 s) e limite global por hora, para controlar custo.
   - Lista de jogadores permitidos (opcional, usando a whitelist que já existe).
5. **Cliente de IA (multi-provedor).** Uma interface única, com dois adaptadores:
   - **Anthropic (nativo)**: Messages API (`messages.create`), para Claude.
   - **OpenAI-compatível**: uma única implementação de *chat completions* com `base_url`, chave e modelo configuráveis. Serve para OpenAI, OpenRouter, Gemini (endpoint compatível do Google) e qualquer outro provedor com essa API.
   - Em ambos: um *system prompt* curto (assistente do servidor, português, no máximo 2 frases), `max_tokens` baixo (ex.: 300), e **sem ferramentas**. O texto do jogador é tratado como dado não confiável.
   - Provedor, modelo, `base_url` e chave vêm da configuração do painel. Trocar de provedor não exige mudar código.
   - Modelo padrão: `claude-haiku-5-5`.

## Painel web de configuração

Uma página simples, para a pessoa colar a chave sem mexer em arquivo:
- Escolher o provedor (Anthropic, OpenAI, Gemini, OpenRouter, endpoint personalizado).
- Colar a chave e escolher o modelo. O painel pode buscar a lista de modelos do provedor, se a API oferecer.
- Botão **Testar conexão**, que faz uma chamada mínima e mostra sucesso ou o erro.
- Campos de limite: cooldown por jogador, limite diário e lista de jogadores permitidos.
- Ligar e desligar o bot.

Regras de segurança para o painel:
- **A chave nunca volta para a tela.** Depois de salva, aparece só como `sk-...ab12` (últimos 4 caracteres).
- A chave é salva em arquivo com permissão `600`, no VPS, e nunca vai para o log nem para o repositório.
- O painel exige senha de administrador. Se for exposto na internet, precisa de HTTPS. Opção mais segura: deixar acessível só pelo túnel SSH, como já fazemos com o Grafana.
- Quem não é administrador não vê nem altera configuração.
6. **Divisor de texto.** O chat do Minecraft aceita mensagens curtas. A resposta é cortada em partes de até ~200 caracteres.
7. **Envio.** Pelo RCON já configurado (`rcon-cli`), com `tellraw @a` para mostrar a resposta de forma identificada, por exemplo `[Claude] ...`. Pode ser `say` se preferir mais simples.

## Onde rodar

**Recomendado: no próprio VPS**, em um container pequeno ao lado do Minecraft.
- Fica ligado 24 horas, sem depender do seu Mac.
- Acessa o log e o RCON direto, sem SSH.
- A chave da API fica só no VPS, em um arquivo `.env` com permissão restrita.

Alternativa: rodar no seu Mac com `ssh minha-vps 'docker logs -f ...'`. Só funciona enquanto o Mac estiver ligado e conectado, então não recomendo.

## Stack sugerida

- Python 3.12, biblioteca oficial `anthropic`, cliente HTTP para o formato OpenAI-compatível e `subprocess` para chamar o `rcon-cli`.
- Painel: FastAPI com uma página HTML simples (sem framework de front-end).
- Configuração em um arquivo JSON protegido (`600`), com a chave cifrada ou, no mínimo, fora do log.
- Sem banco de dados: o cooldown fica em memória, e o log do servidor já é o histórico.
- Container Docker com `restart: unless-stopped`, igual ao resto do VPS.

## Custos e limites

- Cada pergunta usa poucos tokens com Haiku. Com cooldown e limite diário, o gasto fica previsível.
- Defina um limite de gasto na conta da Anthropic antes de colocar no ar.

## Riscos e como tratar

| Risco | Tratamento |
|---|---|
| Jogador tenta manipular o modelo (prompt injection) | Sem ferramentas, então o pior caso é uma resposta estranha no chat |
| Loop: o bot lê a própria mensagem | Ignorar mensagens que começam com `[Claude]` |
| Spam de perguntas | Cooldown por jogador e limite global |
| Resposta longa demais | `max_tokens` baixo e divisor de texto |
| Servidor reinicia e o programa perde a conexão | Reconectar ao log com tentativas e backoff |
| Chave da API vaza | Arquivo `600` no VPS, chave nunca exibida completa, fora do log e do repositório |
| Painel exposto na internet sem senha | Senha de administrador obrigatória, acesso preferencialmente só por túnel SSH |
| Chave de um provedor errado ou sem saldo | Botão "Testar conexão" e mensagem de erro clara no painel |

## Fases

1. **Protótipo local** (no Mac): ler um arquivo de log de exemplo, aplicar o parser e chamar a API. Sem envio ao servidor.
   - Primeiro, o adaptador OpenAI-compatível, testado com **OpenRouter**.
   - Depois, o adaptador **Anthropic** nativo.
2. **Painel web**: escolha de provedor e modelo, campo de chave com botão "Testar conexão", e campo de endpoint personalizado para outros provedores.
3. **Teste no VPS** com RCON, usando um jogador de teste, sem reiniciar o servidor.
4. **Ligar de vez** com cooldown, limite e lista de jogadores permitidos.

## Fora do escopo por enquanto

- **OpenCode**: é um agente de código, não um endpoint de API simples. Pode ser reavaliado depois que o bot estiver funcionando.
- **ChatGPT (assinatura)**: não dá acesso à API. Só entra a chave da API da OpenAI, cobrada à parte.

## Recomendação de provedores

- **OpenRouter** como padrão: uma chave dá acesso a Claude, GPT, Gemini e outros modelos.
- **Anthropic** direto como opção: chama a API oficial, sem intermediário.

## Decisões em aberto

1. Quais provedores entram na primeira versão: Anthropic, OpenAI, Gemini e OpenRouter, e o endpoint personalizado?
2. **ChatGPT**: a assinatura do ChatGPT não dá acesso à API. Para usar, é preciso uma chave da API da OpenAI, cobrada à parte.
3. **OpenCode**: não tenho certeza do que você quer dizer. Se for o agente de código, ele não é um provedor de API direto. Se for um gateway com endpoint próprio, precisamos do endereço dele para configurar como endpoint personalizado.
4. Modelo padrão de cada provedor.
5. Quem pode usar: todos da whitelist ou só você?
6. Onde mostrar a resposta: chat global (`tellraw @a`) ou só para quem perguntou?
7. Limite de gasto mensal em cada conta de provedor: qual valor?
8. Painel: acesso só por túnel SSH (mais seguro) ou com HTTPS público?
