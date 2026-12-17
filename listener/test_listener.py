import os
import tempfile
import threading
import time
import unittest

from parser import find_request, parse_chat
from tail import follow

SAMPLE = [
    "[18:52:09 INFO]: [Not Secure] <davizx_> oi pessoal",
    "[18:52:10 INFO]: [Not Secure] <.IagoVFDM3> @claude qual a seed?",
    "[18:52:11 INFO]: <sthedodavi> @CLAUDE quanto é 2+2",
    "[18:52:12 INFO]: [Not Secure] <Alb_Mercy> @claude",
    "[18:52:13 INFO]: [Rcon] [Claude] resposta do bot",
    "[18:52:14 INFO]: [Not Secure] <davizx_> sem gatilho aqui",
    "[18:52:15 INFO]: davizx_ joined the game",
    "[18:52:16 INFO]: [Not Secure] <davizx_> texto com @claudia no meio",
]


class ParserTests(unittest.TestCase):
    def test_chat_line_with_not_secure_prefix(self):
        msg = parse_chat(SAMPLE[0])
        self.assertEqual(msg.name, "davizx_")
        self.assertEqual(msg.text, "oi pessoal")

    def test_chat_line_without_prefix(self):
        msg = parse_chat(SAMPLE[2])
        self.assertEqual(msg.name, "sthedodavi")

    def test_non_chat_lines_are_ignored(self):
        self.assertIsNone(parse_chat(SAMPLE[6]))  # entrada de jogador
        self.assertIsNone(parse_chat("[18:52:15 INFO]: Done (3.2s)!"))

    def test_bedrock_name_with_dot(self):
        msg = parse_chat(SAMPLE[1])
        req = find_request(msg)
        self.assertEqual(req.player, ".IagoVFDM3")

    def test_trigger_is_case_insensitive_and_extracts_question(self):
        req = find_request(parse_chat(SAMPLE[2]))
        self.assertIsNotNone(req)
        self.assertEqual(req.question, "quanto é 2+2")

    def test_trigger_without_question_is_ignored(self):
        self.assertIsNone(find_request(parse_chat(SAMPLE[3])))

    def test_bot_reply_is_ignored(self):
        self.assertIsNone(parse_chat(SAMPLE[4]))  # linha de RCON não é chat

    def test_normal_chat_is_not_a_request(self):
        self.assertIsNone(find_request(parse_chat(SAMPLE[5])))

    def test_similar_word_does_not_trigger(self):
        self.assertIsNone(find_request(parse_chat(SAMPLE[7])))

    def test_bot_prefixed_text_is_ignored(self):
        msg = parse_chat("[18:52:20 INFO]: [Not Secure] <davizx_> [Claude] @claude oi")
        self.assertIsNone(find_request(msg))


class TailTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.path = os.path.join(self.dir, "latest.log")
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("linha antiga\n")

    def test_follows_new_lines_and_skips_old(self):
        out = []

        def reader():
            for line in follow(self.path, poll_interval=0.05):
                out.append(line)
                if len(out) == 2:
                    return

        t = threading.Thread(target=reader, daemon=True)
        t.start()
        time.sleep(0.2)
        with open(self.path, "a", encoding="utf-8") as f:
            f.write("nova 1\n")
            f.write("nova 2\n")
        t.join(timeout=3)
        self.assertEqual(out, ["nova 1\n", "nova 2\n"])

    def test_handles_truncation_restart(self):
        out = []

        def reader():
            for line in follow(self.path, poll_interval=0.05):
                out.append(line)
                if len(out) == 2:
                    return

        t = threading.Thread(target=reader, daemon=True)
        t.start()
        time.sleep(0.2)
        with open(self.path, "a", encoding="utf-8") as f:
            f.write("antes\n")
        time.sleep(0.2)
        # Simula reinício do servidor: arquivo recriado e menor.
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("depois\n")
        t.join(timeout=3)
        self.assertEqual(out, ["antes\n", "depois\n"])


if __name__ == "__main__":
    unittest.main()
