# Fase 2: Ferramentas de leitura

**Objetivo:** a IA consegue consultar o estado atual do servidor, mas só por funções fixas e somente leitura.

**Depende de:** Fase 1.

## Escopo

- Três ferramentas: `jogadores_online`, `dificuldade_atual`, `info_servidor`.
- Cliente RCON em TypeScript, usado só com comandos fixos.
- Suporte a ferramentas nos dois adaptadores (OpenAI-compatível e Anthropic).
- Laço de execução: a IA pede, o sistema executa, devolve o resultado.
- Limites: 2 chamadas por pergunta, 10 segundos de tempo limite.

**Fora do escopo:** qualquer ferramenta de escrita, comando livre, acesso a arquivos.

## Arquivos a criar

- `panel/api/app/services/rcon/client.ts`: cliente do protocolo RCON.
- `panel/api/app/services/rcon/commands.ts`: lista fixa de comandos. É o único lugar com texto de comando.
- `panel/api/app/services/tools/registry.ts`: nome, descrição, parâmetros e handler de cada ferramenta.
- `panel/api/app/services/tools/loop.ts`: laço de chamada e execução, com limites.
- `panel/api/app/services/tools/tools.ts`: as três ferramentas.
- `panel/api/tests/unit/tools.spec.ts`, `panel/api/tests/unit/rcon.spec.ts`.

## Arquivos a alterar

- `ai/types.ts`: incluir definição de ferramenta e chamada de ferramenta.
- `ai/openai_compatible.ts` e `ai/anthropic.ts`: enviar `tools` e ler as chamadas devolvidas.
- `ask_service.ts`: usar o laço de ferramentas.

## Passos

1. Escrever o cliente RCON: autenticação, envio, leitura da resposta, timeout de 5 segundos.
2. Fixar os comandos em `commands.ts`, por exemplo `list`, `difficulty`, `version`. Nenhum outro arquivo escreve comando.
3. Escrever o registro de ferramentas. Cada uma declara:
   - nome em minúsculas e sem espaço;
   - descrição em português;
   - parâmetros, sem campo de texto livre;
   - handler, que chama um comando fixo e devolve um objeto pequeno.
4. Implementar o laço:
   - chamadas válidas são executadas;
   - nome desconhecido recebe erro, sem execução;
   - parâmetro inválido recebe erro;
   - ao passar de 2 chamadas, o laço para e pede a resposta final.
5. Adaptar os dois provedores para enviar as ferramentas e interpretar as chamadas.
6. Filtrar o resultado do RCON: `jogadores_online` devolve só os nomes, sem IP nem coordenadas.
7. Atualizar a descrição do system prompt: as ferramentas existem e são somente leitura.

## Testes

- Ferramenta fora da lista é rejeitada e não executa nada.
- Parâmetro fora do enum é rejeitado.
- Nenhuma definição de ferramenta tem campo de texto livre (teste que lê o registro).
- O laço para em 2 chamadas.
- Timeout do RCON vira erro amigável, não trava a pergunta.
- `jogadores_online` não devolve IP, porque o teste simula saída com IP e verifica que ele some.
- RCON falso nos testes; nenhum teste fala com servidor real.

## Critério de aceite

- Os testes passam.
- Com o servidor de teste, "quantos jogadores estão online?" responde com o número certo.
- Com o servidor desligado, a resposta diz que não foi possível consultar, sem erro bruto.

## Riscos

- **Vazamento pela saída do RCON:** mitigação pelo filtro e pelo teste.
- **Senha do RCON exposta:** fica só em variável de ambiente, nunca no log nem no prompt.
- **Custo extra:** cada ferramenta soma uma chamada. Mitigação: limite de 2 e orçamento da fase 4.
