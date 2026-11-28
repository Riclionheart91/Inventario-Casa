import asyncio, tempfile, unittest
from unittest import mock
from app import limiti, pagina
from app.accesso import Accesso
from app.service import ApiError


class FakeUp:
    def __init__(self, n): self.n = n
    async def read(self, k=-1): return b"x" * min(self.n, k if k >= 0 else self.n)


class TestUpload(unittest.TestCase):
    def test_troppo_grande(self):
        with self.assertRaises(ApiError) as c:
            asyncio.run(limiti.leggi_foto(FakeUp(limiti.MAX_FOTO + 5)))
        self.assertEqual(c.exception.status, 413)

    def test_ok(self):
        self.assertEqual(len(asyncio.run(limiti.leggi_foto(FakeUp(1000)))), 1000)


def sc(ip): return {"type": "http", "headers": [], "client": (ip, 1)}


class TestVoce(unittest.TestCase):
    def setUp(self): self.a = Accesso(lambda: "x", tempfile.mkdtemp())

    def st(self, tok, t, x, ip="1.2.3.4"):
        try:
            limiti.controlla_token_voce(self.a, tok, t, x, sc(ip)); return 200
        except ApiError as e:
            return e.status

    def test_token_corto_o_vuoto_spento(self):
        self.assertEqual(self.st("abc", "abc", None), 403)
        self.assertEqual(self.st("", "", None), 403)

    def test_ok_query_e_header(self):
        self.assertEqual(self.st("gettone-lungo", "gettone-lungo", None), 200)
        self.assertEqual(self.st("gettone-lungo", "", "gettone-lungo"), 200)

    def test_errato(self):
        self.assertEqual(self.st("gettone-lungo", "no", None), 401)

    def test_blocco_dopo_errori_solo_per_quell_indirizzo(self):
        for _ in range(5): self.assertEqual(self.st("gettone-lungo", "no", None, "9.9.9.9"), 401)
        self.assertEqual(self.st("gettone-lungo", "gettone-lungo", None, "9.9.9.9"), 429)
        self.assertEqual(self.st("gettone-lungo", "gettone-lungo", None, "8.8.8.8"), 200)


class TestRedirect(unittest.TestCase):
    def test_redirect_verso_rete_privata_rifiutato(self):
        req = mock.Mock(full_url="https://esempio.it/a")
        with mock.patch.object(pagina, "indirizzo_pubblico", lambda u: "192.168" not in u):
            with self.assertRaises(ValueError):
                pagina._Redir().redirect_request(req, None, 302, "Found", {}, "http://192.168.1.113:8123/")
