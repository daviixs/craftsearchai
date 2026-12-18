# Fase 5: Implantação no VPS

**Objetivo:** o bot roda no VPS, junto do servidor, com o mínimo de acesso possível.

**Depende de:** Fase 4.

## Escopo

- Container do painel e do bot, separado do Minecraft.
- Acesso ao RCON pela rede interna do Docker.
- Logs montados só leitura.
- Base de conhecimento montada só leitura, a partir de uma pasta no VPS fora do git, com backup próprio.
- Painel acessível só por túnel SSH.
- Backup antes e teste com jogador de teste.

**Fora do escopo:** domínio público para o painel.

## Decisões de segurança

- **Sem socket do Docker.** Quem tem acesso ao socket controla o host. O bot fala com o RCON por TCP na rede interna.
- **Logs em leitura:** montar apenas a pasta `logs/` do volume do Minecraft, com `:ro`.
- **Usuário não root:** o container roda com o mesmo UID do Minecraft (1000) ou outro UID próprio.
- **Segredos em arquivo `600`:** `APP_KEY`, senha do RCON e chave do provedor.
- **Rede:** o container do painel não expõe porta para a internet. Acesso por túnel SSH.

## Arquivos a criar

- `panel/Dockerfile`: imagem com Node 24, build do front e da API, usuário não root.
- `panel/docker-compose.yml` (ou bloco no Coolify): serviço, volumes e rede.
- `panel/deploy/README.md`: comandos de implantação e de túnel SSH.
- `panel/deploy/env.example`: variáveis sem valores reais.

## Passos

1. **Backup:** rodar `mc-backup.sh` e conferir o arquivo gerado.
2. **Imagem:** build local, testar com `docker run` no Mac apontando para um log de exemplo.
3. **Rede:** descobrir o nome do container do Minecraft na rede do Docker e confirmar que a porta do RCON responde de dentro do container do painel.
4. **Volumes:**
   - logs do Minecraft, somente leitura;
   - banco do painel, volume próprio;
   - nenhum outro.
5. **Variáveis:** criar o arquivo `600` no VPS. Nunca passar segredo como argumento de linha de comando.
6. **Subir sem o bot ligado:** o painel sobe, o login funciona, a configuração salva.
7. **Ligar o bot** só depois do passo 6 passar.
8. **Teste:** jogador de teste faz `@claude` e recebe resposta. Conferir o histórico.
9. **Acesso:** confirmar que o painel não responde pelo IP público, só pelo túnel.

## Testes

- Dentro do container: o usuário não é root (`id -u`).
- Dentro do container: não existe `/var/run/docker.sock`.
- Dentro do container: a pasta de logs não aceita escrita.
- Porta 5173 e 3333 não respondem pelo IP público.
- Túnel SSH abre o painel e o login funciona.

## Critério de aceite

- Todos os testes de acesso passam.
- O servidor de Minecraft continua no ar durante e depois da implantação, sem reinício não planejado.
- Rollback documentado: parar o container do painel não afeta o Minecraft.

## Riscos

- **Reinício do Minecraft durante a implantação:** a implantação não deve reiniciar o servidor. Se precisar, avisar no chat antes.
- **Porta do RCON exposta:** confirmar que o RCON não está publicado no host.
- **Perda do banco do painel:** volume próprio e backup incluído no `mc-backup.sh` ou em rotina separada.
- **Confusão entre os dois backups:** o backup do mundo e o do painel ficam em pastas diferentes.
