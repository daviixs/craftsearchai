# Planos do bot `@claude`

Índice das fases. Cada fase é um commit separado, com testes, e só começa depois de aprovada a anterior.

| # | Plano | Depende de | Entrega |
|---|---|---|---|
| 0 | [Decisões](00-decisoes.md) | nada | respostas do dono do servidor |
| 1 | [Base de conhecimento](01-base-conhecimento.md) | 0 | respostas com contexto curado, sem ferramentas |
| 2 | [Ferramentas de leitura](02-ferramentas-leitura.md) | 1 | IA consulta jogadores e dificuldade por lista fechada |
| 3 | [Ligação com o chat](03-ligacao-chat.md) | 2 | `@claude` respondido dentro do jogo |
| 4 | [Endurecimento](04-endurecimento.md) | 3 | testes de injeção, filtros, orçamento |
| 5 | [Implantação](05-implantacao.md) | 4 | rodando no VPS, com acesso restrito |

Princípios que valem para todas as fases:
- Mínimo privilégio: cada componente tem só o acesso que precisa.
- Segredos nunca entram no contexto da IA, no log nem no repositório.
- Nada que o jogador escreve vira comando de servidor.
- Testes antes do código; teste de segurança é obrigatório quando a fase toca em dados ou em ferramentas.
