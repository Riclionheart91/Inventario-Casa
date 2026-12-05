"""Versione esterna su GitHub Pages: build (tools/build_pages.py), pagina di avvio e trasporto.js (con node, senza rete)."""
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

QUI = os.path.dirname(os.path.abspath(__file__))
RADICE = os.path.dirname(os.path.dirname(QUI))
STATIC = os.path.join(RADICE, "inventario_casa", "app", "static")
TRASPORTO = os.path.join(STATIC, "trasporto.js")


def _carica_build():
    spec = importlib.util.spec_from_file_location("build_pages", os.path.join(RADICE, "tools", "build_pages.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class TBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="pages_")
        cls.out = os.path.join(cls.tmp, "dist")
        cls.mod = _carica_build()
        cls.mod.costruisci(cls.out, quiet=True)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def _t(self, n):
        return open(os.path.join(self.out, n), encoding="utf-8").read()

    def test_file_attesi(self):
        for n in ("index.html", "app.js", "trasporto.js", "avvio.js", "avvio.css", "sw.js", "manifest.json", "versione.json", "tema.css", ".nojekyll"):
            self.assertTrue(os.path.exists(os.path.join(self.out, n)), n)

    def test_ordine_degli_script(self):
        h = self._t("index.html")
        srcs = re.findall(r'<script src="([^"?]+)', h)
        self.assertEqual(srcs[:2], ["trasporto.js", "avvio.js"])   # prima di ogni altro script
        self.assertIn("app.js", srcs)
        self.assertLess(srcs.index("trasporto.js"), srcs.index("app.js"))
        self.assertIn('href="avvio.css', h)

    def test_cache_busting_coerente(self):
        h = self._t("index.html")
        v = re.search(r'app\.js\?v=([^"]+)', h).group(1)
        self.assertIn("trasporto.js?v=" + v, h)
        self.assertIn("avvio.js?v=" + v, h)
        ver = re.search(r'^version:\s*"([^"]+)"', open(os.path.join(RADICE, "inventario_casa", "config.yaml"), encoding="utf-8").read(), re.M).group(1)
        self.assertEqual(json.loads(self._t("versione.json"))["versione"], ver)
        self.assertIn("inventario-pages-" + ver, self._t("sw.js"))

    def test_sorgente_index_intatto(self):
        s = open(os.path.join(STATIC, "index.html"), encoding="utf-8").read()
        self.assertNotIn("trasporto.js", s)
        self.assertNotIn("avvio.js", s)

    def test_percorsi_relativi(self):
        m = json.loads(self._t("manifest.json"))
        self.assertEqual((m["start_url"], m["scope"]), ("./", "./"))
        for i in m["icons"]:
            self.assertFalse(i["src"].startswith("/"), i["src"])
        for n in ("index.html", "sw.js", "manifest.json", "avvio.js", "avvio.css", "trasporto.js"):
            t = self._t(n)
            self.assertIsNone(re.search(r"""(?:src|href)=["']/[^/]""", t), n)
            self.assertIsNone(re.search(r"""["'`(]/api[/"'`?]""", t.replace("'/api/websocket'", "")), n + ": riferimento assoluto a /api")
        sw = self._t("sw.js")
        self.assertNotIn("'/", sw.replace("'/ ", ""))   # nessun percorso assoluto nel service worker
        self.assertIn("addAll", sw)

    def test_nessun_riferimento_assoluto_api_in_tutta_l_app(self):
        for dp, _, files in os.walk(self.out):
            for f in files:
                if f.endswith((".js", ".html", ".css")):
                    t = open(os.path.join(dp, f), encoding="utf-8").read()
                    self.assertIsNone(re.search(r"""(?:fetch\(|src=|href=|url\()\s*["']/api""", t), f)

    def test_non_ripulisce_cartelle_altrui(self):
        d = tempfile.mkdtemp(prefix="altrui_")
        try:
            open(os.path.join(d, "dati.txt"), "w").write("x")
            with self.assertRaises(SystemExit):
                self.mod.costruisci(d, quiet=True)
            self.assertTrue(os.path.exists(os.path.join(d, "dati.txt")))
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_ricostruzione_sopra_la_precedente(self):
        self.mod.costruisci(self.out, quiet=True)
        self.assertTrue(os.path.exists(os.path.join(self.out, "index.html")))

    def test_trasporto_non_scrive_token_nei_log(self):
        t = open(TRASPORTO, encoding="utf-8").read()
        self.assertNotRegex(t, r"console\.")
        # l'unico sito contattato e' quello scelto dall'utente: nessun indirizzo http(s) fisso nel codice di rete
        self.assertEqual(re.findall(r"https?://[a-z0-9.-]+\.[a-z]{2,}", t.replace("https://casa.esempio.it", "")), [])


HARNESS = r"""
const vm = require('vm'), fs = require('fs');
const codice = fs.readFileSync(process.argv[2], 'utf8');
const esiti = [];
const b64 = (s) => Buffer.from(s).toString('base64');

function nuovo(opz) {
  opz = opz || {};
  const mem = new Map(Object.entries(opz.storage || {}));
  const sockets = [], fetchLog = [], nav = [];
  class FakeWS {
    constructor(url) {
      this.url = url; this.sent = []; sockets.push(this);
      setImmediate(() => this.onmessage({ data: JSON.stringify({ type: 'auth_required' }) }));
    }
    send(s) {
      const m = JSON.parse(s); this.sent.push(m);
      if (m.type === 'auth') this.ric(m.access_token === opz.rifiuta ? { type: 'auth_invalid' } : { type: 'auth_ok' });
      else if (m.type === 'inventario/api') (opz.gestore || (() => {}))(m, this);
    }
    ric(o) { setImmediate(() => this.onmessage({ data: JSON.stringify(o) })); }
    close() { if (!this.chiuso) { this.chiuso = true; setImmediate(() => this.onclose && this.onclose()); } }
  }
  const sb = {
    localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    location: { origin: 'https://utente.github.io', pathname: opz.pathname || '/inv/', search: opz.search || '', href: 'https://utente.github.io/inv/' + (opz.search || ''), assign: (u) => nav.push(u) },
    history: { replaceState: () => {} },
    WebSocket: FakeWS, Response, Headers, Blob, FormData, URL, URLSearchParams, btoa, atob, crypto: require('crypto').webcrypto,
    setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, Date, JSON, Uint8Array, Map, Promise,
    fetch: async (u, o) => { fetchLog.push([u, o]); return (opz.fetch || (async () => new Response('{}', { status: 400 })))(u, o); },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(codice, sb);
  return { sb, mem, sockets, fetchLog, nav };
}
const tokenValido = (extra) => JSON.stringify(Object.assign({ access: 'ACC1', refresh: 'REF1', scade: Date.now() + 3600000 }, extra || {}));
const base = (extra) => Object.assign({ inv_ha_url: 'https://ha.esempio.it', inv_ha_tok: tokenValido() }, extra || {});
const uguali = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'diverso') + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b)); };
const vero = (c, m) => { if (!c) throw new Error(m || 'falso'); };
const prove = [];
const prova = (n, f) => prove.push([n, f]);

prova('messaggio_get_e_decodifica_json', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'application/json', corpo: b64(JSON.stringify({ ok: true, n: 'è' })) } }) });
  const r = await t.sb.INV_RETE('./api/stock?x=1', { method: 'GET', headers: {} });
  uguali(r.status, 200); vero(r.ok);
  uguali(await r.json(), { ok: true, n: 'è' });
  const s = t.sockets[0];
  uguali(s.url, 'wss://ha.esempio.it/api/websocket');
  uguali(s.sent[0], { type: 'auth', access_token: 'ACC1' });
  const m = s.sent[1];
  uguali({ type: m.type, metodo: m.metodo, percorso: m.percorso, tipo: m.tipo, corpo: m.corpo }, { type: 'inventario/api', metodo: 'GET', percorso: 'api/stock?x=1', tipo: '', corpo: null });
  uguali(m.id, 1);
});
prova('post_json_con_corpo_base64', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'application/json', corpo: b64('{}') } }) });
  await t.sb.INV_RETE('./api/movimento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ barcode: '1', nome: 'caffè' }) });
  const m = t.sockets[0].sent[1];
  uguali([m.metodo, m.percorso, m.tipo], ['POST', 'api/movimento', 'application/json']);
  uguali(JSON.parse(Buffer.from(m.corpo, 'base64').toString('utf8')), { barcode: '1', nome: 'caffè' });
});
prova('binario_andata_e_ritorno', async () => {
  const bin = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  let ricevuto = null;
  const t = nuovo({ storage: base(), gestore: (m, s) => { ricevuto = m.corpo; s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'image/jpeg', corpo: bin.toString('base64') } }); } });
  const r = await t.sb.INV_RETE('./api/off/foto/123', { method: 'GET' });
  uguali(r.headers.get('content-type'), 'image/jpeg');
  uguali(Buffer.from(await r.arrayBuffer()).toString('hex'), bin.toString('hex'));
  await t.sb.INV_RETE('./api/foto', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: new Blob([bin], { type: 'image/jpeg' }) });
  uguali(Buffer.from(t.sockets[0].sent[2].corpo, 'base64').toString('hex'), bin.toString('hex'));
});
prova('base64_senza_padding_e_con_a_capo', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'text/plain', corpo: 'aGVs\nbG8' } }) });
  uguali(await (await t.sb.INV_RETE('./api/x')).text(), 'hello');
});
prova('formdata_multipart', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'application/json', corpo: b64('{}') } }) });
  const fd = new FormData(); fd.append('barcode', '123'); fd.append('file', new Blob(['abc'], { type: 'image/jpeg' }), 'foto.jpg');
  await t.sb.INV_RETE('./api/foto', { method: 'POST', body: fd });
  const m = t.sockets[0].sent[1];
  vero(/^multipart\/form-data; boundary=/.test(m.tipo), 'tipo ' + m.tipo);
  vero(Buffer.from(m.corpo, 'base64').toString('latin1').includes('name="barcode"'));
});
prova('stato_http_dell_addon_passa_com_e', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 422, tipo: 'application/json', corpo: b64('{"detail":"no"}') } }) });
  const r = await t.sb.INV_RETE('./api/x', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
  uguali(r.status, 422); vero(!r.ok); uguali(await r.json(), { detail: 'no' });
});
prova('stato_204_senza_corpo', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 204, tipo: '', corpo: '' } }) });
  uguali((await t.sb.INV_RETE('./api/x', { method: 'DELETE' })).status, 204);
});
prova('errore_ponte_comando_sconosciuto_502', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: false, error: { code: 'unknown_command', message: 'Unknown command.' } }) });
  const r = await t.sb.INV_RETE('./api/stock');
  uguali(r.status, 502);
  const j = await r.json();
  vero(j.errore.includes('Il ponte con Home Assistant non risponde') && j.errore.includes('«Inventario Casa»'), j.errore);
  uguali(t.sb.INV_TRASPORTO.stato().fase, 'ponte');
});
prova('errore_ponte_generico_e_non_autorizzato', async () => {
  let n = 0;
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: false, error: n++ ? { code: 'unauthorized', message: 'x' } : { code: 'home_assistant_error', message: 'Add-on fermo' } }) });
  const r1 = await t.sb.INV_RETE('./api/stock'); uguali(r1.status, 502); vero((await r1.json()).errore.includes('Add-on fermo'));
  const r2 = await t.sb.INV_RETE('./api/stock'); uguali(r2.status, 401);
});
prova('corpo_troppo_grande_413', async () => {
  const t = nuovo({ storage: base(), gestore: () => { throw new Error('non doveva partire'); } });
  const r = await t.sb.INV_RETE('./api/foto', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: new Blob([new Uint8Array(2400000)], { type: 'image/jpeg' }) });
  uguali(r.status, 413); vero((await r.json()).errore.startsWith('Foto troppo grande per l\'accesso esterno'));
  uguali(t.sockets.length, 0);
});
prova('percorso_fuori_da_api_rifiutato', async () => {
  const t = nuovo({ storage: base() });
  uguali((await t.sb.INV_RETE('https://altro.sito/api/x')).status, 400);
  uguali((await t.sb.INV_RETE('./index.html')).status, 400);
  uguali(t.sockets.length, 0);
});
prova('url_assoluto_della_stessa_app_ok', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: 'text/plain', corpo: b64('k') } }) });
  await t.sb.INV_RETE('https://utente.github.io/inv/api/esporta.csv');
  uguali(t.sockets[0].sent[1].percorso, 'api/esporta.csv');
});
prova('rinnovo_token_scaduto', async () => {
  const t = nuovo({
    storage: base({ inv_ha_tok: tokenValido({ scade: Date.now() - 1000 }) }),
    fetch: async () => new Response(JSON.stringify({ access_token: 'ACC2', expires_in: 1800 }), { status: 200 }),
    gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }),
  });
  uguali((await t.sb.INV_RETE('./api/x')).status, 200);
  const [u, o] = t.fetchLog[0];
  uguali(u, 'https://ha.esempio.it/auth/token');
  const q = new URLSearchParams(o.body);
  uguali([q.get('grant_type'), q.get('refresh_token'), q.get('client_id')], ['refresh_token', 'REF1', 'https://utente.github.io/inv/']);
  uguali(t.sockets[0].sent[0].access_token, 'ACC2');
  uguali(JSON.parse(t.mem.get('inv_ha_tok')).refresh, 'REF1');
});
prova('token_rifiutato_dal_websocket_si_rinnova_una_volta', async () => {
  const t = nuovo({
    storage: base(), rifiuta: 'ACC1',
    fetch: async () => new Response(JSON.stringify({ access_token: 'ACC9', expires_in: 1800 }), { status: 200 }),
    gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }),
  });
  uguali((await t.sb.INV_RETE('./api/x')).status, 200);
  uguali(t.sockets.length, 2); uguali(t.sockets[1].sent[0].access_token, 'ACC9');
});
prova('accesso_revocato_401_e_stato_scaduto', async () => {
  const t = nuovo({ storage: base({ inv_ha_tok: tokenValido({ scade: 0 }) }), fetch: async () => new Response('{"error":"invalid_grant"}', { status: 400 }) });
  const r = await t.sb.INV_RETE('./api/x');
  uguali(r.status, 401); vero((await r.json()).errore.includes('scaduto'));
  uguali(t.sb.INV_TRASPORTO.stato().fase, 'scaduto');
  uguali(t.mem.has('inv_ha_tok'), false);
});
prova('home_assistant_irraggiungibile_502', async () => {
  const t = nuovo({ storage: base({ inv_ha_tok: tokenValido({ scade: 0 }) }), fetch: async () => { throw new TypeError('Failed to fetch'); } });
  const r = await t.sb.INV_RETE('./api/x');
  uguali(r.status, 502); vero((await r.json()).errore.includes('non è raggiungibile'));
  uguali(t.sb.INV_TRASPORTO.stato().fase, 'irraggiungibile');
  uguali(t.mem.has('inv_ha_tok'), true);   // un errore di rete non cancella l'accesso
});
prova('riapre_il_websocket_se_cade', async () => {
  const t = nuovo({ storage: base(), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }) });
  await t.sb.INV_RETE('./api/x');
  t.sockets[0].close(); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  uguali((await t.sb.INV_RETE('./api/x')).status, 200);
  uguali(t.sockets.length, 2);
});
prova('connessione_persa_dopo_l_invio_get_ripetuta_post_no', async () => {
  let n = 0;
  const t = nuovo({ storage: base(), gestore: (m, s) => { if (n++ === 0) s.close(); else s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }); } });
  uguali((await t.sb.INV_RETE('./api/x')).status, 200);   // GET: ripetuta sul nuovo websocket
  uguali(t.sockets.length, 2);
  const t2 = nuovo({ storage: base(), gestore: (m, s) => s.close() });
  const r = await t2.sb.INV_RETE('./api/x', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
  uguali(r.status, 502); uguali(t2.sockets.length, 1);   // POST: non si rimanda (doppione)
});
prova('risposte_fuori_ordine_correlate_per_id', async () => {
  const code = [];
  const t = nuovo({ storage: base(), gestore: (m, s) => { code.push([m, s]); if (code.length === 2) { for (const [mm, ss] of code.reverse()) ss.ric({ id: mm.id, type: 'result', success: true, result: { stato: 200, tipo: 'text/plain', corpo: b64(mm.percorso) } }); } } });
  const [a, b] = await Promise.all([t.sb.INV_RETE('./api/a'), t.sb.INV_RETE('./api/b')]);
  uguali([await a.text(), await b.text()], ['api/a', 'api/b']);
  uguali(t.sockets.length, 1);
});
prova('timeout_110_secondi', async () => {
  const pend = [];
  const t = nuovo({ storage: base() });
  const T = t.sb.INV_TRASPORTO.creaTrasporto({
    wsUrl: 'wss://ha.esempio.it/api/websocket', WS: t.sb.WebSocket, base: 'https://utente.github.io/inv/', ottieniToken: async () => 'ACC1',
    setTimeout: (f, ms) => { pend.push([f, ms]); return pend.length; }, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  });
  const p = T.rete('./api/lento');
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const f = pend.find((x) => x[1] === 110000);
  vero(f, 'timer da 110 s mancante');
  f[0]();
  const r = await p;
  uguali(r.status, 504); vero((await r.json()).errore.includes('110'));
});
prova('senza_accesso_la_richiesta_resta_in_attesa', async () => {
  const t = nuovo({ storage: { inv_ha_url: 'https://ha.esempio.it' } });
  const r = await Promise.race([t.sb.INV_RETE('./api/x'), new Promise((ok) => setTimeout(() => ok('attesa'), 50))]);
  uguali(r, 'attesa'); uguali(t.sb.INV_TRASPORTO.stato().fase, 'login'); uguali(t.sockets.length, 0);
});
prova('senza_indirizzo_stato_indirizzo', async () => {
  const t = nuovo({});
  uguali(t.sb.INV_TRASPORTO.stato().fase, 'indirizzo');
  uguali(t.sb.INV_TRASPORTO.impostaIndirizzo('http://casa.esempio.it').ok, false);
  uguali(t.sb.INV_TRASPORTO.impostaIndirizzo('ha.esempio.it/lovelace/0').url, 'https://ha.esempio.it');
  uguali(t.mem.get('inv_ha_url'), 'https://ha.esempio.it');
});
prova('inizio_login_oauth', async () => {
  const t = nuovo({});
  t.sb.INV_TRASPORTO.impostaIndirizzo('https://ha.esempio.it:8123');
  t.sb.INV_TRASPORTO.iniziaAccesso();
  const u = new URL(t.nav[0]);
  uguali(u.origin + u.pathname, 'https://ha.esempio.it:8123/auth/authorize');
  uguali([u.searchParams.get('client_id'), u.searchParams.get('redirect_uri'), u.searchParams.get('response_type')], ['https://utente.github.io/inv/', 'https://utente.github.io/inv/', 'code']);
  uguali(u.searchParams.get('state'), t.mem.get('inv_ha_state'));
});
prova('ritorno_dal_login_scambia_il_codice', async () => {
  const t = nuovo({ storage: { inv_ha_url: 'https://ha.esempio.it', inv_ha_state: 'S1' }, search: '?code=CODICE&state=S1',
    fetch: async () => new Response(JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_in: 1800 }), { status: 200 }),
    gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }) });
  uguali((await t.sb.INV_RETE('./api/x')).status, 200);   // la richiesta aspetta il termine del login
  const q = new URLSearchParams(t.fetchLog[0][1].body);
  uguali([q.get('grant_type'), q.get('code')], ['authorization_code', 'CODICE']);
  uguali(JSON.parse(t.mem.get('inv_ha_tok')).refresh, 'R');
});
prova('state_diverso_rifiutato', async () => {
  const t = nuovo({ storage: { inv_ha_url: 'https://ha.esempio.it', inv_ha_state: 'S1' }, search: '?code=C&state=ALTRO' });
  await new Promise((r) => setTimeout(r, 20));
  uguali(t.sb.INV_TRASPORTO.stato().fase, 'errore'); uguali(t.fetchLog.length, 0); uguali(t.mem.has('inv_ha_tok'), false);
});
prova('esci_cancella_indirizzo_e_gettoni', async () => {
  const t = nuovo({ storage: base(), search: '?esci=1' });
  await new Promise((r) => setTimeout(r, 20));   // l'avvio attende il ripristino dalla copia di sicurezza
  uguali([t.mem.has('inv_ha_url'), t.mem.has('inv_ha_tok'), t.sb.INV_TRASPORTO.stato().fase], [false, false, 'indirizzo']);
});
prova('nessun_dato_va_altrove_che_a_ha', async () => {
  const t = nuovo({ storage: base({ inv_ha_tok: tokenValido({ scade: 0 }) }), fetch: async () => new Response(JSON.stringify({ access_token: 'N', expires_in: 1800 }), { status: 200 }), gestore: (m, s) => s.ric({ id: m.id, type: 'result', success: true, result: { stato: 200, tipo: '', corpo: '' } }) });
  await t.sb.INV_RETE('./api/x');
  vero(t.fetchLog.every(([u]) => u.startsWith('https://ha.esempio.it/')));
  vero(t.sockets.every((s) => s.url.startsWith('wss://ha.esempio.it/')));
});
prova('immagini_api_diventano_blob', async () => {
  const sbx = {};
  class Img { constructor() { this._src = ''; this.attr = {}; this.eventi = []; } get src() { return this._src; } set src(v) { this._src = String(v); this.attr.src = String(v); } removeAttribute(k) { delete this.attr[k]; } dispatchEvent(e) { this.eventi.push(e.type); } }
  const t = nuovo({ storage: base() });
  const chiamate = [];
  const rt = { HTMLImageElement: Img, URL: { createObjectURL: () => 'blob:finto/1', revokeObjectURL: () => {} }, Event: class { constructor(t) { this.type = t; } } };
  t.sb.INV_TRASPORTO.installaImmagini(rt, async (u) => { chiamate.push(u); return u.includes('manca') ? new Response('', { status: 404 }) : new Response(new Blob(['x'], { type: 'image/jpeg' }), { status: 200 }); });
  const a = new Img(); a.src = './api/off/foto/123?t=1';
  const e = new Img(); e.src = 'https://esterno.example/foto.jpg';
  const m = new Img(); m.src = './api/off/foto/manca';
  uguali(e.src, 'https://esterno.example/foto.jpg');
  uguali(a.attr.src, undefined);
  await new Promise((r) => setTimeout(r, 30));
  uguali(a.src, 'blob:finto/1'); uguali(chiamate, ['./api/off/foto/123?t=1', './api/off/foto/manca']);
  uguali(m.eventi, ['error']);
});

(async () => {
  for (const [n, f] of prove) {
    try { await f(); console.log('OK ' + n); } catch (e) { console.log('KO ' + n + ': ' + (e && e.message)); }
  }
  process.exit(0);
})();
"""


@unittest.skipUnless(shutil.which("node"), "node non disponibile")
class TTrasporto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        d = tempfile.mkdtemp(prefix="trasp_")
        cls.dir = d
        p = os.path.join(d, "harness.js")
        open(p, "w", encoding="utf-8").write(HARNESS)
        r = subprocess.run(["node", p, TRASPORTO], capture_output=True, text=True, timeout=120)
        cls.out = r.stdout
        cls.err = r.stderr
        cls.esiti = dict((m.group(2), m.group(1) == "OK") for m in re.finditer(r"^(OK|KO) ([a-z0-9_]+)", r.stdout, re.M))
        cls.dettagli = dict((m.group(1), m.group(2)) for m in re.finditer(r"^KO ([a-z0-9_]+): (.*)$", r.stdout, re.M))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir, ignore_errors=True)

    def test_sintassi(self):
        r = subprocess.run(["node", "--check", TRASPORTO], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_scenari(self):
        self.assertGreaterEqual(len(self.esiti), 20, self.out + self.err)
        for n, ok in sorted(self.esiti.items()):
            with self.subTest(n):
                self.assertTrue(ok, self.dettagli.get(n, ""))


if __name__ == "__main__":
    unittest.main()
