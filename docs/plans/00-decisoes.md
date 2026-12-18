# Fase 0: Decisões

**Objetivo:** fechar as escolhas que mudam o que será construído. Sem isso, as outras fases param.

## Perguntas

1. **Seed.** Pode aparecer nas respostas do bot?
   - Padrão proposto: **não**. A seed dá vantagem a quem a conhece, e a base de conhecimento não a inclui.
2. **Quem pode usar `@claude`.**
   - Opção A: qualquer jogador da whitelist.
   - Opção B: só uma lista manual de nomes.
   - Padrão proposto: **A**, com lista manual como limite extra.
3. **Onde fica a base de conhecimento.**
   - Opção A: no repositório (`panel/api/knowledge/`). Precisa ser pública e sem dados sensíveis.
   - Opção B: só no VPS, fora do git.
   - Padrão proposto: **A**.
4. **Onde a resposta aparece.**
   - Opção A: chat inteiro (`tellraw @a`).
   - Opção B: só para quem perguntou.
   - Padrão proposto: **A**, para todos verem o que a IA responde.
5. **Limite de gasto.** Valor mensal na conta do provedor e teto diário no painel.
6. **Modelo padrão.** Haiku (barato) ou Sonnet (melhor resposta).
   - Padrão proposto: **Haiku**.

## Decisões tomadas

| # | Pergunta | Decisão |
|---|---|---|
| 1 | Seed nas respostas | **Não aparece** |
| 2 | Quem usa `@claude` | **Todos da whitelist** |
| 3 | Onde fica a base de conhecimento | **Só no VPS**, fora do git |
| 4 | Onde a resposta aparece | **Chat inteiro** (`tellraw @a`) |
| 5 | Modelo padrão | **Haiku** |
| 6 | Teto de gasto mensal | **US$ 10 por mês** |

### Consequências nos outros planos

- **Fase 1:** a base vive numa pasta fora do repositório, lida por uma variável `KNOWLEDGE_DIR`. Os testes de varredura de segurança continuam valendo para o conteúdo, mas os arquivos de exemplo que forem versionados precisam ser só de demonstração.
- **Fase 1 e 5:** como a base não está no git, ela precisa de backup próprio, junto com o do painel.
- **Fase 4:** o teto de US$ 10 por mês é o limite de referência do orçamento diário (cerca de US$ 0,33 por dia). A fase 4 precisa calcular esse teto e bloquear ao atingi-lo.
- **Fase 3:** a resposta vai para `tellraw @a`, então todo jogador vê o que a IA disse. Isso aumenta a importância do filtro de saída da fase 4.

## Critério de aceite

Decisões registradas acima, com as consequências refletidas nos planos das fases 1 a 5.

## Fora desta fase

Escrever código. Esta fase só decide.
