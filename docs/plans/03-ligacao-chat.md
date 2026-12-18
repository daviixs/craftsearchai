# Fase 3: Ligação com o chat

**Objetivo:** o `@claude` digitado no jogo é respondido dentro do jogo, com os filtros de uso já funcionando.

**Depende de:** Fase 2.

## Escopo

- Porta do listener de Python para TypeScript, dentro do AdonisJS.
- Leitura do `latest.log` em tempo real, sem reprocessar histórico.
- Pipeline com filtros: cooldown por jogador, limite diário, lista de permitidos, liga e desliga.
- Envio de resposta por `tellraw`.
- Registro no histórico com `source: 'chat'`.

**Fora do escopo:** ferramentas de escrita, mudança de modelo, interface nova.

## Arquivos a criar

- `panel/api/app/services/chat/parser.ts`: porta de `listener/parser.py`.
- `panel/api/app/services/chat/tail.ts`: porta de `listener/tail.py`, com rotação e reinício.
- `panel/api/app/services/chat/pipeline.ts`: filtros, chamada à IA, envio, registro.
- `panel/api/app/services/chat/tellraw.ts`: monta o JSON do `tellraw` com escape correto.
- `panel/api/app/services/chat/splitter.ts`: divide a resposta em pedaços de ~200 caracteres.
- `panel/api/app/services/chat/limits.ts`: cooldown por jogador e contador diário, em memória.
- `panel/api/app/services/chat/service.ts`: sobe o tail e o pipeline juntos, ligado no startup.
- `panel/api/tests/unit/chat-*.spec.ts`.

## Arquivos a alterar

- `start/app.ts` ou provider equivalente: iniciar o serviço de chat no startup.
- `Setting`: campo para liga e desliga do bot.
- Painel: botão de liga e desliga e contador de bloqueios.

## Passos

1. **Porta do parser.** Os 12 testes do Python viram testes em TypeScript, com os mesmos casos.
2. **Tail.** Começa do fim do arquivo. Detecta troca de arquivo (inode) e truncamento (tamanho menor), e reabre do início.
3. **Pipeline,** nesta ordem:
   1. Linha é chat? Se não, descarta.
   2. Começa com `[Claude]` ou veio do próprio bot? Descarta.
   3. Contém `@claude <pergunta>`? Se não, descarta.
   4. Bot desligado? Descarta.
   5. Pergunta acima de 300 caracteres? Responde com aviso curto, sem chamar a IA.
   6. Jogador em cooldown? Responde com aviso curto (uma vez por janela), sem chamar a IA.
   7. Limite diário atingido? Responde com aviso curto, sem chamar a IA.
   8. Jogador não permitido? Descarta em silêncio.
   9. Chama `ask` com `source: 'chat'`, `player`, e a pergunta.
   10. Divide a resposta, monta o `tellraw` e envia pelo RCON da fase 2.
4. **Envio.** Cada pedaço vira uma linha. O prefixo `[Claude]` identifica o bot e serve para o filtro do passo 2.
5. **Escape.** O JSON do `tellraw` é gerado com `JSON.stringify`, nunca por concatenação de texto.
6. **Liga e desliga.** Campo na configuração. Desligado, o tail continua lendo, mas nada é respondido.
7. **Startup.** O serviço começa a partir do fim do log. Reinício do servidor é detectado e o tail reabre.

## Testes

- Os 12 testes de parser passam em TypeScript.
- Cooldown: segunda pergunta dentro da janela não chama a IA.
- Limite diário: ao atingir, nenhuma chamada e aviso enviado.
- Bot não responde à própria mensagem `[Claude]`.
- Resposta longa vira vários `tellraw`, sem cortar no meio de palavra quando possível.
- Caracteres especiais e aspas na resposta não quebram o JSON.
- Desligado, nada é enviado.
- Tudo com IA falsa, RCON falso e linhas de log simuladas.

## Critério de aceite

- Testes passam.
- Em um servidor de teste, com um jogador de teste: `@claude qual a dificuldade?` recebe resposta no chat, e a pergunta aparece na aba Respostas com `source: chat`.
- Segunda pergunta do mesmo jogador dentro do cooldown recebe o aviso, e nenhuma chamada extra aparece no painel.

## Riscos

- **Loop:** o bot ler a própria mensagem. Mitigação: prefixo e teste.
- **Spam:** muitas perguntas seguidas. Mitigação: cooldown e limite diário.
- **Servidor reiniciar durante uma resposta:** a resposta pode falhar. Mitigação: erro registrado, sem tentar de novo.
- **Substituir o listener Python antes de validar:** mitigação: manter o Python rodando até a fase 3 passar nos testes.
