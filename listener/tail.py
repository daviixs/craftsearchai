"""Acompanha um arquivo de log como `tail -F`, lidando com rotação e reinício."""

import os
import time
from typing import Iterator


def follow(path: str, poll_interval: float = 0.5, start_at_end: bool = True) -> Iterator[str]:
    """Gera cada linha nova do arquivo.

    - Se o arquivo não existir ainda, espera até aparecer.
    - Se o arquivo for trocado (novo inode) ou truncado (ficou menor),
      reabre do início. O Paper faz isso ao reiniciar o servidor.
    - Com start_at_end=True, linhas antigas não são reprocessadas.
    """
    fh = None
    inode = None
    pos = 0
    first_open = True

    while True:
        if fh is None:
            try:
                fh = open(path, "r", encoding="utf-8", errors="replace")
            except FileNotFoundError:
                time.sleep(poll_interval)
                continue
            st = os.fstat(fh.fileno())
            inode = st.st_ino
            if first_open and start_at_end:
                fh.seek(0, os.SEEK_END)
            first_open = False
            pos = fh.tell()

        line = fh.readline()
        if line:
            if line.endswith("\n"):
                pos = fh.tell()
                yield line
            else:
                # Linha ainda sendo escrita: volta e espera o resto.
                fh.seek(pos)
                time.sleep(poll_interval)
            continue

        # Sem linha nova: verifica rotação ou truncamento.
        try:
            st = os.stat(path)
        except FileNotFoundError:
            fh.close()
            fh = None
            time.sleep(poll_interval)
            continue

        if st.st_ino != inode or st.st_size < pos:
            fh.close()
            fh = None
            pos = 0
            continue

        time.sleep(poll_interval)
