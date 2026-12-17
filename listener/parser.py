"""Interpreta linhas do latest.log do Paper e identifica pedidos ao @claude."""

import re
from dataclasses import dataclass
from typing import Optional

# Exemplo: [18:52:09 INFO]: [Not Secure] <davizx_> oi pessoal
# O prefixo [Not Secure] aparece em mensagens sem assinatura (jogadores offline).
CHAT_RE = re.compile(
    r"^\[(?P<time>\d{2}:\d{2}:\d{2}) (?P<level>[A-Z]+)\]: "
    r"(?:\[Not Secure\] )?"
    r"<(?P<name>[^>]+)> (?P<msg>.*)$"
)

# Pedido ao Claude: "@claude" seguido de espaço e da pergunta.
TRIGGER_RE = re.compile(r"(?<!\S)@claude\s+(?P<question>\S.*)$", re.IGNORECASE)

# Respostas do próprio bot ficam marcadas assim; ignoramos para não entrar em loop.
BOT_PREFIX = "[Claude]"


@dataclass(frozen=True)
class ChatMessage:
    time: str
    name: str
    text: str


@dataclass(frozen=True)
class Request:
    player: str
    question: str
    time: str


def parse_chat(line: str) -> Optional[ChatMessage]:
    """Devolve a mensagem de chat da linha, ou None se a linha não for chat."""
    m = CHAT_RE.match(line.rstrip("\r\n"))
    if not m:
        return None
    return ChatMessage(time=m["time"], name=m["name"], text=m["msg"])


def find_request(msg: ChatMessage) -> Optional[Request]:
    """Se a mensagem pedir o Claude, devolve o pedido; senão None."""
    if msg.text.lstrip().startswith(BOT_PREFIX):
        return None
    m = TRIGGER_RE.search(msg.text)
    if not m:
        return None
    question = m["question"].strip()
    if not question:
        return None
    return Request(player=msg.name, question=question, time=msg.time)
