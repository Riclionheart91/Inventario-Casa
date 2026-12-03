"""Ponte con Home Assistant lato app: intestazione X-Ponte-Token accettata solo da rete interna, a tempo costante."""
import asyncio, os, tempfile, unittest
from unittest import mock
from app import accesso
from app.accesso import Accesso

TOK = "token-di-prova-" + "x" * 30


def chiama(acc, ip, token=None, path="/api/stock", extra=None):
    out = {}
    async def inner(scope, receive, send):
        out["app"] = True
        await send({"type": "http.response.start", "status": 200, "headers": []}); await send({"type": "http.response.body", "body": b"ok"})
    h = [(b"x-ponte-token", token.encode())] if token is not None else []
    h += extra or []
    scope = {"type": "http", "method": "GET", "path": path, "query_string": b"", "headers": h, "client": (ip, 1), "scheme": "http"}
    async def receive(): return {"type": "http.request", "body": b"", "more_body": False}
    async def send(m):
        if m["type"] == "http.response.start": out["st"] = m["status"]; out["h"] = dict(m["headers"])
    asyncio.run(acc.middleware(inner)(scope, receive, send))
    return out


class T(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.f = os.path.join(self.d, "ponte_token")
        open(self.f, "w").write(TOK + "\n")
        p = mock.patch.dict(os.environ, {"PONTE_TOKEN_FILE": self.f}); p.start(); self.addCleanup(p.stop)
        self.t = [1000.0]
        self.a = Accesso(lambda: "famiglia123", tempfile.mkdtemp(), lambda: self.t[0])

    def test_token_giusto_da_rete_interna(self):
        for ip in ("172.30.32.1", "172.17.0.5", "127.0.0.1"):
            self.assertTrue(chiama(self.a, ip, TOK).get("app"), ip)

    def test_funziona_anche_senza_codice_famiglia(self):
        a = Accesso(lambda: "", tempfile.mkdtemp(), lambda: self.t[0])
        self.assertTrue(chiama(a, "172.30.32.1", TOK).get("app"))

    def test_da_ip_pubblico_no(self):
        o = chiama(self.a, "8.8.8.8", TOK)
        self.assertFalse(o.get("app")); self.assertEqual(o["st"], 401)

    def test_proxy_con_forwarded_for_no(self):
        o = chiama(self.a, "127.0.0.1", TOK, extra=[(b"x-forwarded-for", b"8.8.8.8")])
        self.assertFalse(o.get("app"))
        o = chiama(self.a, "127.0.0.1", TOK, extra=[(b"x-forwarded-for", b"172.30.32.1")])
        self.assertFalse(o.get("app"))

    def test_token_sbagliato_no_e_conta_errore(self):
        for _ in range(5):
            self.assertFalse(chiama(self.a, "172.30.32.1", "sbagliato").get("app"))
        self.assertTrue(self.a.bloccato("172.30.32.1"))
        # bloccato: neanche il token giusto passa finche dura il blocco
        self.assertFalse(chiama(self.a, "172.30.32.1", TOK).get("app"))
        self.t[0] += accesso.BLOCCO_SECONDI + 1
        self.assertTrue(chiama(self.a, "172.30.32.1", TOK).get("app"))

    def test_senza_intestazione_resta_il_login(self):
        o = chiama(self.a, "172.30.32.1")
        self.assertFalse(o.get("app")); self.assertEqual(o["st"], 401)

    def test_file_mancante_o_vuoto_mai_accettato(self):
        os.remove(self.f)
        self.assertFalse(chiama(self.a, "172.30.32.1", TOK).get("app"))
        self.assertFalse(chiama(self.a, "172.30.32.1", "").get("app"))
        open(self.f, "w").write("  \n")
        self.assertFalse(chiama(self.a, "172.30.32.9", "").get("app"))
        self.assertFalse(chiama(self.a, "172.30.32.9", " ").get("app"))

    def test_cache_segue_la_modifica_del_file(self):
        self.assertTrue(chiama(self.a, "172.30.32.1", TOK).get("app"))
        open(self.f, "w").write("nuovo-token-" + "y" * 30)
        os.utime(self.f, ns=(10**18, 10**18))
        self.assertFalse(chiama(self.a, "172.30.32.1", TOK).get("app"))
        self.assertTrue(chiama(self.a, "172.30.32.2", "nuovo-token-" + "y" * 30).get("app"))

    def test_confronto_a_tempo_costante(self):
        with mock.patch("app.accesso.hmac.compare_digest", wraps=accesso.hmac.compare_digest) as cd:
            chiama(self.a, "172.30.32.1", TOK)
            self.assertTrue(cd.called)

    def test_intestazioni_di_sicurezza_invariate(self):
        o = chiama(self.a, "172.30.32.1", TOK)
        for k in (b"x-frame-options", b"content-security-policy", b"referrer-policy", b"x-content-type-options"):
            self.assertIn(k, o["h"])

    def test_token_mai_nella_risposta(self):
        o = chiama(self.a, "8.8.8.8", TOK)
        self.assertNotIn(TOK.encode(), repr(o).encode())


if __name__ == "__main__":
    unittest.main()
