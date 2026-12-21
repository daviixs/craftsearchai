# Datapacks do servidor

`bemvindo/` é a cópia do datapack instalado em `porcoporco/datapacks/bemvindo` no VPS.

Ele manda uma mensagem de boas-vindas a quem entra pela primeira vez (cerca de 10 s depois da entrada, para dar tempo do login do EasyAuth). Depois marca o jogador com a tag `bemvindo.ok` e não repete.

Para atualizar: copie a pasta para o VPS, apague os arquivos `._*` do macOS e rode `reload` pelo RCON.
