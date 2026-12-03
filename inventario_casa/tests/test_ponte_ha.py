"""Ponte Home Assistant: integrazione (con moduli homeassistant/aiohttp/voluptuous FINTI) e script dell'app ponte_ha. Niente rete."""
import asyncio, base64, importlib.util, os, stat, subprocess, sys, tempfile, types, unittest
from unittest import mock

RADICE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "ponte_ha"))
INTEGRAZIONE = os.path.join(RADICE, "integrazione", "custom_components", "inventario_casa")
TOK = "token-finto-di-prova-" + "z" * 20


class ClientError(Exception): pass


class Risposta:
    def __init__(self, stato=200, corpo=b"{}", tipo="application/json", lunghezza="auto"):
        self.status, self.headers, self._c = stato, {"Content-Type": tipo, "Set-Cookie": "a=b"}, corpo
        self.content_length = len(corpo) if lunghezza == "auto" else lunghezza
        self.content = self
    async def iter_chunked(self, n):
        for i in range(0, len(self._c), n):
            yield self._c[i:i + n]
    async def __aenter__(self): return self
    async def __aexit__(self, *a): return False


class Sessione:
    def __init__(self, risposta=None, errore=None):
        self.risposta, self.errore, self.chiamate = risposta or Risposta(), errore, []
    def request(self, metodo, url, **kw):
        self.chiamate.append((metodo, url, kw))
        if self.errore: raise self.errore
        return self.risposta


def moduli_finti():
    m = {}
    aio = types.ModuleType("aiohttp"); aio.ClientError = ClientError; aio.ClientSession = Sessione
    aio.ClientTimeout = lambda total=None: ("timeout", total)
    m["aiohttp"] = aio
    vol = types.ModuleType("voluptuous")
    vol.Required = vol.Optional = lambda k, default=None: k
    vol.Any = lambda *a: a
    vol.Schema = lambda x: x
    m["voluptuous"] = vol
    ha = types.ModuleType("homeassistant")
    wa = types.ModuleType("homeassistant.components.websocket_api")
    wa.registrati = []
    wa.websocket_command = lambda schema: (lambda f: f)
    wa.async_response = lambda f: f
    wa.async_register_command = lambda hass, f: wa.registrati.append(f)
    wa.ActiveConnection = object
    comp = types.ModuleType("homeassistant.components"); comp.websocket_api = wa
    ce = types.ModuleType("homeassistant.config_entries")
    class ConfigFlow:
        def __init_subclass__(cls, domain=None, **kw): cls.domain = domain
    ce.ConfigFlow = ConfigFlow; ce.ConfigEntry = object
    core = types.ModuleType("homeassistant.core"); core.HomeAssistant = object
    for n, mod in (("homeassistant", ha), ("homeassistant.components", comp), ("homeassistant.components.websocket_api", wa),
                   ("homeassistant.config_entries", ce), ("homeassistant.core", core)):
        m[n] = mod
    ha.components, ha.config_entries, ha.core = comp, ce, core
    return m


class Hass:
    def __init__(self, host=None):
        self.data = {}
        self.config_entries = self
        self._e = [types.SimpleNamespace(data={"host": host} if host else {})]
    def async_entries(self, d): return self._e
    async def async_add_executor_job(self, f, *a): return f(*a)


class Conn:
    def __init__(self, user="u"): self.user, self.err, self.res = user, None, None
    def send_error(self, i, code, msg): self.err = (i, code, msg)
    def send_result(self, i, r): self.res = (i, r)


def carica():
    spec = importlib.util.spec_from_file_location("cc_inv", os.path.join(INTEGRAZIONE, "__init__.py"), submodule_search_locations=[INTEGRAZIONE])
    mod = importlib.util.module_from_spec(spec)
    sys.modules["cc_inv"] = mod
    spec.loader.exec_module(mod)
    return mod


def msg(**kw):
    d = {"id": 7, "type": "inventario/api", "metodo": "GET", "percorso": "api/stock?x=1", "tipo": "", "corpo": None}
    d.update(kw); return d


class IntegrazioneTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.f = os.path.join(self.d, "ponte_token")
        open(self.f, "w").write(TOK + "\n")
        self.m = moduli_finti()
        p = mock.patch.dict(sys.modules, self.m); p.start(); self.addCleanup(p.stop)
        self.addCleanup(lambda: [sys.modules.pop(k, None) for k in [k for k in sys.modules if k.startswith("cc_inv")]])
        self.mod = carica()
        self.pt = sys.modules["cc_inv.ponte"]
        self.pt.FILE_TOKEN = self.f
        self.pt._cache.update(chiave=None, token="")

    def esegui(self, m, sessione, host=None, conn=None):
        conn = conn or Conn()
        with mock.patch.object(self.mod, "_sessione", lambda hass: sessione):
            asyncio.run(self.mod.ws_inventario_api(Hass(host), conn, m))
        return conn

    def test_percorsi_non_ammessi(self):
        for p in ("stock", "/api/stock", "api/../x", "api//x", "http://evil/api/x", "api/%2e%2e/x", "api/a b", "api\\x", "xapi/stock", ""):
            s = Sessione(); c = self.esegui(msg(percorso=p), s)
            self.assertEqual(c.err[1], "percorso_non_ammesso", p); self.assertEqual(s.chiamate, [])

    def test_metodo_non_ammesso(self):
        for mt in ("PATCH", "OPTIONS", "TRACE", ""):
            s = Sessione(); c = self.esegui(msg(metodo=mt), s)
            self.assertEqual(c.err[1], "metodo_non_ammesso"); self.assertEqual(s.chiamate, [])

    def test_inoltro_corretto_token_e_base64(self):
        corpo = '{"a":"è"}'.encode()
        s = Sessione(Risposta(201, b"\x00\xffabc", "image/png"))
        c = self.esegui(msg(metodo="post", percorso="api/stock", tipo="application/json", corpo=base64.b64encode(corpo).decode()), s)
        met, url, kw = s.chiamate[0]
        self.assertEqual((met, url), ("POST", "http://ddecf2a3-inventario-casa:8099/api/stock"))
        self.assertEqual(kw["data"], corpo)
        self.assertEqual(kw["headers"], {"X-Ponte-Token": TOK, "Content-Type": "application/json"})
        self.assertFalse(kw["allow_redirects"]); self.assertEqual(kw["timeout"], ("timeout", 110))
        self.assertEqual(c.res[0], 7)
        self.assertEqual(c.res[1], {"stato": 201, "tipo": "image/png", "corpo": base64.b64encode(b"\x00\xffabc").decode()})

    def test_nessun_cookie_ne_altre_intestazioni(self):
        s = Sessione()
        self.esegui(msg(headers={"Cookie": "x=1"}, cookie="x=1", tipo=""), s)
        h = s.chiamate[0][2]["headers"]
        self.assertEqual(set(h), {"X-Ponte-Token"})

    def test_errori_dell_app_passano_come_stato(self):
        c = self.esegui(msg(), Sessione(Risposta(403, b'{"errore":"x"}')))
        self.assertEqual(c.res[1]["stato"], 403); self.assertIsNone(c.err)

    def test_host_configurato(self):
        s = Sessione(); self.esegui(msg(), s, host="altro-host")
        self.assertTrue(s.chiamate[0][1].startswith("http://altro-host:8099/api/"))

    def test_corpo_troppo_grande(self):
        grande = base64.b64encode(b"a" * (3 * 1024 * 1024 + 1)).decode()
        s = Sessione(); c = self.esegui(msg(metodo="POST", corpo=grande), s)
        self.assertEqual(c.err[1], "corpo_troppo_grande"); self.assertEqual(s.chiamate, [])
        c = self.esegui(msg(metodo="POST", corpo=base64.b64encode(b"a" * (3 * 1024 * 1024)).decode()), Sessione())
        self.assertIsNone(c.err)

    def test_corpo_base64_errato(self):
        c = self.esegui(msg(metodo="POST", corpo="@@non-base64@@"), Sessione())
        self.assertEqual(c.err[1], "corpo_non_valido")

    def test_risposta_troppo_grande(self):
        c = self.esegui(msg(), Sessione(Risposta(200, b"a" * (3 * 1024 * 1024 + 1))))
        self.assertEqual(c.err[1], "risposta_troppo_grande")
        c = self.esegui(msg(), Sessione(Risposta(200, b"a" * 10, lunghezza=None)))   # senza Content-Length
        self.assertIsNone(c.err)
        c = self.esegui(msg(), Sessione(Risposta(200, b"a" * (3 * 1024 * 1024 + 1), lunghezza=None)))
        self.assertEqual(c.err[1], "risposta_troppo_grande")

    def test_errori_in_italiano(self):
        c = self.esegui(msg(), Sessione(errore=ClientError("boom")))
        self.assertEqual(c.err[1], "non_raggiungibile"); self.assertIn("non è raggiungibile", c.err[2])
        c = self.esegui(msg(), Sessione(errore=asyncio.TimeoutError()))
        self.assertEqual(c.err[1], "timeout"); self.assertIn("secondi", c.err[2])
        os.remove(self.f)
        c = self.esegui(msg(), Sessione())
        self.assertEqual(c.err[1], "ponte_non_attivo")
        self.assertEqual(c.err[2], "Il ponte non è ancora attivo: avvia l'app «Ponte Home Assistant».")

    def test_token_mai_negli_errori(self):
        c = self.esegui(msg(), Sessione(errore=ClientError(TOK)))
        self.assertNotIn(TOK, repr(c.err))

    def test_cache_token_segue_il_file(self):
        self.assertEqual(self.pt.leggi_token(self.f), TOK)
        open(self.f, "w").write("altro-token-" + "q" * 20); os.utime(self.f, ns=(10**18, 10**18))
        self.assertTrue(self.pt.leggi_token(self.f).startswith("altro-token-"))

    def test_registrazione_una_sola_volta_e_utente(self):
        h = Hass()
        asyncio.run(self.mod.async_setup_entry(h, object())); asyncio.run(self.mod.async_setup_entry(h, object()))
        self.assertEqual(len(self.m["homeassistant.components.websocket_api"].registrati), 1)
        c = self.esegui(msg(), Sessione(), conn=Conn(user=None))
        self.assertEqual(c.err[1], "non_autorizzato")

    def test_file_dell_integrazione(self):
        import json
        j = json.load(open(os.path.join(INTEGRAZIONE, "manifest.json")))
        self.assertEqual((j["domain"], j["config_flow"], j["integration_type"], j["iot_class"]), ("inventario_casa", True, "service", "local_push"))
        for l in ("it", "en"):
            json.load(open(os.path.join(INTEGRAZIONE, "translations", l + ".json"), encoding="utf-8"))


class ScriptTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.cfg = os.path.join(self.d, "config"); os.makedirs(self.cfg)
        self.tok = os.path.join(self.d, "share", "inventario_casa", "ponte_token")
        self.env = dict(os.environ, PONTE_SORGENTE=INTEGRAZIONE, PONTE_CONFIG=self.cfg, PONTE_TOKEN_FILE=self.tok, RUOTA_TOKEN="false")

    def lancia(self, **kw):
        return subprocess.run([sys.executable, os.path.join(RADICE, "avvio.py")], env=dict(self.env, **kw), capture_output=True, text=True)

    def test_copia_e_token(self):
        vecchia = os.path.join(self.cfg, "custom_components", "inventario_casa"); os.makedirs(vecchia)
        open(os.path.join(vecchia, "vecchio.txt"), "w").write("x")
        altra = os.path.join(self.cfg, "custom_components", "altra"); os.makedirs(altra); open(os.path.join(altra, "k"), "w").write("k")
        r = self.lancia()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse(os.path.exists(os.path.join(vecchia, "vecchio.txt")))
        for f in ("__init__.py", "manifest.json", "ponte.py", "config_flow.py"):
            self.assertTrue(os.path.isfile(os.path.join(vecchia, f)), f)
        self.assertTrue(os.path.isfile(os.path.join(altra, "k")))      # altre integrazioni intatte
        t = open(self.tok).read()
        self.assertEqual(len(t), 48)
        self.assertEqual(stat.S_IMODE(os.stat(self.tok).st_mode), 0o600)
        self.assertNotIn(t, r.stdout + r.stderr)
        self.assertIn("Riavvia Home Assistant", r.stdout)
        self.assertIn("Aggiungi integrazione → Inventario Casa", r.stdout)

    def test_non_sovrascrive_e_ruota(self):
        self.lancia(); t1 = open(self.tok).read()
        os.chmod(self.tok, 0o644)
        r = self.lancia(); self.assertEqual(open(self.tok).read(), t1)
        self.assertEqual(stat.S_IMODE(os.stat(self.tok).st_mode), 0o600)
        r = self.lancia(RUOTA_TOKEN="true"); t2 = open(self.tok).read()
        self.assertNotEqual(t1, t2); self.assertEqual(len(t2), 48)
        self.assertNotIn(t1, r.stdout); self.assertNotIn(t2, r.stdout)
        self.assertEqual(stat.S_IMODE(os.stat(self.tok).st_mode), 0o600)

    def test_errore_senza_config(self):
        r = self.lancia(PONTE_CONFIG=os.path.join(self.d, "manca"))
        self.assertEqual(r.returncode, 1); self.assertIn("ERRORE", r.stdout)


if __name__ == "__main__":
    unittest.main()
