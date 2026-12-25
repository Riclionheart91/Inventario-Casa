"""Layout e uso senza rete (palette scura, FAB, fogli trascinabili, banner e coda offline).
Controlli sul testo dei file statici, piu la logica della coda provata con node (se c'e)."""
import json
import os
import re
import shutil
import subprocess
import unittest

STATIC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "static")


def leggi(n):
    with open(os.path.join(STATIC, n), encoding="utf-8") as f:
        return f.read()


class TPalette(unittest.TestCase):
    def test_variabili_scure(self):
        css = leggi("ios.css")
        radice = re.search(r"^:root\{([^}]*)\}", css, re.M).group(1)
        for var, val in [("--bg", "#0B1220"), ("--s1", "#141C2E"), ("--s3", "#1E2A44"), ("--bd", "#26314A"), ("--tx", "#fff"),
                         ("--tx2", "#C9D2E3"), ("--mut", "#8E99B3"), ("--ok", "#34C759"), ("--warn", "#FFD700"), ("--bad", "#FF3B30")]:
            self.assertIn(var + ":" + val, radice, var)
        self.assertIn("color-scheme:dark", radice)

    def test_accento_resta_rosso_e_niente_arancio(self):
        tutto = "".join(leggi(n) for n in ("ios.css", "ios2.css", "tema.css", "style.css", "app.js", "index.html", "fogli.js", "offline.js"))
        self.assertNotIn("ff7a00", tutto.lower())
        self.assertIn("--acc:#fc3350", leggi("ios.css"))
        self.assertIn("--acc:#cf1a35", leggi("tema.css"))

    def test_tema_chiaro_segue_il_telefono(self):
        css = leggi("tema.css")
        self.assertIn("@media (prefers-color-scheme: light)", css)
        self.assertIn(":root[data-tema=auto]{--bg:#f2f2f7", css)        # il chiaro e quello di prima
        self.assertIn("--tx2:#66666c", css)                               # le nuove variabili hanno un valore anche nel chiaro

    def test_testo_attenuato_mai_piu_scuro(self):
        css = leggi("ios.css") + leggi("ios2.css")
        for vietato in ("#636366", "#48484a", "#5a5a5e", "#39393d"):
            self.assertNotIn(vietato, css)


class TElementiNuovi(unittest.TestCase):
    def test_html(self):
        h = leggi("index.html")
        self.assertIn('id="fab"', h)
        self.assertIn('aria-label="Azioni rapide"', h)
        self.assertIn('id="rete"', h)
        self.assertIn('role="status"', h)
        self.assertLess(h.index("offline.js"), h.index("app.js"))
        self.assertIn("fogli.js", h)
        self.assertRegex(h, r'src="offline\.js\?v=')
        self.assertRegex(h, r'src="fogli\.js\?v=')

    def test_fab_solo_su_telefono_e_44px(self):
        css = leggi("ios2.css")
        self.assertRegex(css, r"\.fab\{display:none\}")
        self.assertIn(".fab:not([hidden]){display:flex", css)
        self.assertIn("min-width:44px;min-height:44px", css)
        self.assertIn(".rete-b{flex:none;min-width:44px;min-height:44px", css)
        js = leggi("app.js")
        self.assertIn("FAB_SCHEDE = ['stock', 'prod', 'ctrl']", js)
        self.assertIn("tastieraAperta", js)
        self.assertIn("scegli('Cosa vuoi fare?'", js)       # riusa il menu esistente, nessuna logica duplicata

    def test_banner_coda_e_foglio(self):
        js = leggi("app.js")
        for pezzo in ("Senza rete", "Azioni in attesa", "Scarta", "Serve la rete.", "InvOffline", "e.http = r.status"):
            self.assertIn(pezzo, js)
        self.assertIn("localStorage", leggi("offline.js"))

    def test_rete_non_toccata_e_resta_il_punto_unico(self):
        js = leggi("app.js")
        self.assertIn("function rete(url, opt) { return (window.INV_RETE || window.fetch.bind(window))(url, opt); }", js)
        senza_commenti = re.sub(r"/\*.*?\*/", "", js.replace("window.fetch.bind", ""), flags=re.S)
        self.assertEqual(len(re.findall(r"\bfetch\(", senza_commenti)), 0, "fetch() diretto fuori da rete()")
        self.assertEqual(len(re.findall(r"\bfetch\(", leggi("offline.js") + leggi("fogli.js"))), 0)

    def test_fogli_trascinabili(self):
        js = leggi("fogli.js")
        for pezzo in ("touchmove", "prefers-reduced-motion", "SOGLIA", "fg-maniglia", "Escape", "scorribile"):
            self.assertIn(pezzo, js)
        self.assertIn("#scheda,#offscheda,#etichetta,#chat-ai,#ricette,#pick,#coda-foglio", js)
        self.assertIn(".fg-maniglia", leggi("ios.css"))

    def test_vibrazione_non_bloccante(self):
        js = leggi("app.js")
        self.assertRegex(js, r"function vibra\(tipo\) \{ try \{")
        self.assertGreaterEqual(js.count("vibra("), 6)
        self.assertIn("try { if (window.haptic) window.haptic(t || 'tic'); }", leggi("fogli.js"))

    def test_reduced_motion_nei_css(self):
        self.assertIn("prefers-reduced-motion", leggi("ios.css"))
        self.assertIn("prefers-reduced-motion:reduce){.fab", leggi("ios2.css"))


@unittest.skipUnless(shutil.which("node"), "node non disponibile")
class TCodaNode(unittest.TestCase):
    """La logica della coda (offline.js) provata davvero con node."""
    SCRIPT = r"""
const O = require(process.argv[1]);
const out = {};
const mem = () => { const d = {}; return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, _d: d }; };
const body = (t, q, p) => ({ barcode: '123456789', tipo: t, location: 'Casa', quantita: q, categoria: 'Dispensa', prodotto: p || 'Latte' });
(async () => {
  // classificazione errori
  out.rete_typeerror = O.eRete(new TypeError('Failed to fetch'), true);
  const eh = new Error('Errore 403'); eh.http = 403;
  out.rete_http = O.eRete(eh, true);
  out.rete_http_offline = O.eRete(eh, false);
  out.rete_altro_offline = O.eRete(new Error('x'), false);
  out.rete_altro_online = O.eRete(new Error('x'), true);
  out.percorsi = [O.scrivibile('POST', 'api/movimento'), O.scrivibile('GET', 'api/movimento'), O.scrivibile('POST', 'api/foto'), O.scrivibile('POST', 'api/suggerisci'), O.scrivibile('POST', 'api/impostazioni'), O.scrivibile('post', './api/movimento')];

  // ordine, persistenza, errore HTTP, rete che manca
  const st = mem(); let online = false; const inviate = [], scartate = []; let modo = 'ok';
  const invia = it => new Promise((ok, ko) => setTimeout(() => {
    if (modo === 'rete') return ko(new TypeError('Failed to fetch'));
    if (it.body.quantita === 77) { const e = new Error('Quantita non valida'); e.http = 400; return ko(e); }
    inviate.push(it.body.tipo + it.body.quantita); ok({ ok: true });
  }, 1));
  let camb = 0;
  const c = O.creaCoda({ storage: st, online: () => online, invia, cambio: () => camb++, scartata: (it, e) => scartate.push(it.label + '|' + e.message) });
  c.aggiungi('POST', 'api/movimento', body('Carico', 2)); c.aggiungi('POST', 'api/movimento', body('Scarico', 1)); c.aggiungi('POST', 'api/movimento', body('Carico', 77)); c.aggiungi('POST', 'api/movimento', body('Carico', 5));
  out.n = c.conta();
  out.delta = c.delta(O.chiaveRiga(body('Carico', 1)));
  out.persistita = JSON.parse(st._d[O.CHIAVE]).length;
  try { c.aggiungi('POST', 'api/foto', {}); out.rifiuta_foto = false; } catch (e) { out.rifiuta_foto = true; }
  // riapertura dell'app: stessa coda dal disco
  const c2 = O.creaCoda({ storage: st, online: () => online, invia, cambio: () => {}, scartata: (it, e) => scartate.push(it.label + '|' + e.message) });
  out.riaperta = c2.conta();
  // offline: non invia nulla
  let es = await c2.parti(); out.offline = { fermata: es.fermata, inviate: es.inviate.length, resta: c2.conta() };
  // online ma la rete cade a meta: si ferma, il resto resta
  online = true; modo = 'rete'; es = await c2.parti(); out.cade = { fermata: es.fermata, resta: c2.conta() };
  // rete tornata: parte tutto in ordine, la 77 e scartata con errore HTTP
  modo = 'ok'; const [p1, p2] = [c2.parti(), c2.parti()]; out.stessa_promessa = p1 === p2;
  es = await p1;
  out.finale = { inviate, scartate, resta: c2.conta(), nScartate: es.scartate.length, fermata: es.fermata, su_disco: JSON.parse(st._d[O.CHIAVE]).length };
  // scarto manuale
  const c3 = O.creaCoda({ storage: mem(), online: () => true, invia });
  const a = c3.aggiungi('POST', 'api/movimento', body('Carico', 1)); c3.aggiungi('POST', 'api/movimento', body('Carico', 3));
  out.scarto = [c3.scarta(a.id), c3.conta(), c3.scarta('inesistente')];
  // memoria corrotta: non esplode
  const rotto = mem(); rotto.setItem(O.CHIAVE, '{non json'); out.corrotta = O.creaCoda({ storage: rotto }).conta();
  console.log(JSON.stringify(out));
})();
"""

    def test_coda(self):
        r = subprocess.run(["node", "-e", self.SCRIPT, os.path.join(STATIC, "offline.js")], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        o = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertTrue(o["rete_typeerror"])
        self.assertFalse(o["rete_http"])                      # un errore HTTP non e mai "rete"
        self.assertFalse(o["rete_http_offline"])
        self.assertTrue(o["rete_altro_offline"])              # navigator.onLine false: e rete
        self.assertFalse(o["rete_altro_online"])
        self.assertEqual(o["percorsi"], [True, False, False, False, False, True])   # solo i movimenti si accodano
        self.assertEqual(o["n"], 4)
        self.assertEqual(o["delta"], 83)                 # 2 - 1 + 77 + 5
        self.assertEqual(o["persistita"], 4)
        self.assertTrue(o["rifiuta_foto"])
        self.assertEqual(o["riaperta"], 4)                    # sopravvive alla chiusura dell'app
        self.assertEqual(o["offline"], {"fermata": "rete", "inviate": 0, "resta": 4})
        self.assertEqual(o["cade"], {"fermata": "rete", "resta": 4})
        self.assertTrue(o["stessa_promessa"])                 # niente doppi invii
        f = o["finale"]
        self.assertEqual(f["inviate"], ["Carico2", "Scarico1", "Carico5"])   # in ordine
        self.assertEqual(f["nScartate"], 1)
        self.assertIn("Quantita non valida", f["scartate"][0])
        self.assertEqual((f["resta"], f["su_disco"], f["fermata"]), (0, 0, ""))
        self.assertEqual(o["scarto"], [True, 1, False])
        self.assertEqual(o["corrotta"], 0)


if __name__ == "__main__":
    unittest.main()
