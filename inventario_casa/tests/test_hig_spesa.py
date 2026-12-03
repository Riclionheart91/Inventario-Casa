"""Allineamento iOS (HIG) di Spesa, Da fare e Condividi su Open Food Facts: controlli statici su stili, ruoli aria e struttura."""
import os
import re
import unittest

STATIC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "static")


def leggi(n):
    with open(os.path.join(STATIC, n), encoding="utf-8") as f:
        return f.read()


def corpo(js, nome):
    """Testo della funzione `nome` di app.js (fino alla prossima funzione dello stesso livello)."""
    i = js.index("function " + nome + "(")
    m = re.search(r"\n  function \w+\(|\n  /\* -{5,}", js[i + 10:])
    return js[i:i + 10 + (m.start() if m else len(js))]


class TCss(unittest.TestCase):
    def setUp(self):
        self.css = leggi("hig_spesa.css")

    def test_collegato_dopo_tema(self):
        h = leggi("index.html")
        self.assertIn("hig_spesa.css", h)
        self.assertLess(h.index("tema.css"), h.index("hig_spesa.css"))

    def test_font_solo_in_rem(self):
        for m in re.finditer(r"font-size:([^;}]*)", self.css):
            v = m.group(1).replace("max(16px,1rem)", "")
            self.assertNotRegex(v, r"\d\s*px", "font-size in px: " + m.group(0))

    def test_aree_di_tocco_44(self):
        for sel in (".sp-chk,.hs-chk{", "#v-spesa .sp-row .sp-plus,#v-spesa .sp-row .sp-x{", "#v-spesa .chip,#v-off .chip{",
                    "#v-off .offname{", "#off-conf .oc-seg button{"):
            i = self.css.index(sel)
            blocco = self.css[i:self.css.index("}", i)]
            self.assertRegex(blocco, r"(min-)?(height|width):44px|min-height:44px", sel)
        self.assertIn("width:44px;height:44px", self.css)

    def test_nessuna_altezza_fissa_sul_testo(self):
        # righe, schede e pulsanti usano min-height: le sole altezze fisse sono per spunte, immagini, tasti quadrati
        for m in re.finditer(r"([^{}]+)\{([^}]*)\}", self.css):
            sel, corpo_ = m.group(1), m.group(2)
            if re.search(r"(^|;)height:\d+px", corpo_):
                self.assertRegex(sel, r"chk|\.th|\.sq|input|::after", sel)

    def test_colori_semantici(self):
        # niente colori esadecimali tranne il bianco sul rosso e la spunta
        for m in re.finditer(r"#[0-9a-fA-F]{3,8}\b", re.sub(r"url\([^)]*\)", "", self.css)):
            self.assertIn(m.group(0).lower(), ("#fff",), m.group(0))

    def test_movimento_e_contrasto(self):
        self.assertIn("prefers-reduced-motion:reduce", self.css)
        self.assertIn("prefers-contrast:more", self.css)
        self.assertIn("focus-visible", self.css)

    def test_spunta_cerchio_vera(self):
        self.assertIn("appearance:none", self.css)
        self.assertIn("border-radius:50%", self.css)

    def test_azione_principale_distinta(self):
        self.assertIn("#v-bozze .btns .btn.ok{flex-basis:100%;background:var(--acc)", self.css)


class THtml(unittest.TestCase):
    def test_stati_annunciati(self):
        h = leggi("index.html")
        self.assertRegex(h, r'id="spesa-stato"[^>]*role="status"|role="status"[^>]*id="spesa-stato"')
        self.assertRegex(h, r'id="da-fare-vuoto"[^>]*role="status"')


class TJs(unittest.TestCase):
    def setUp(self):
        self.js = leggi("app.js")

    def test_spesa_lista_e_stato(self):
        c = corpo(self.js, "renderSpesa")
        self.assertIn("setAttribute('role', 'list')", c)
        self.assertIn("setAttribute('role', 'listitem')", c)
        self.assertIn("spesa-stato", c)
        self.assertIn("chk.type = 'checkbox'", c)         # casella vera, non un surrogato
        self.assertIn("'sp-chk'", c)
        self.assertIn("'sr'", c)                           # stato letto da VoiceOver
        self.assertIn("aria-label', 'Comprato", c)         # +1 e × restano pulsanti veri con nome
        self.assertIn("aria-label', 'Togli dalla lista per oggi", c)

    def test_bozze_approvazioni_scadenze_elenchi(self):
        for f in ("renderBozze", "renderAppr", "renderScad", "renderOffConf"):
            c = corpo(self.js, f)
            self.assertIn("setAttribute('role', 'list')", c, f)
            self.assertIn("'listitem'", c, f)

    def test_approva_prima_per_voiceover(self):
        c = corpo(self.js, "renderBozze")
        self.assertIn("[ok, cerca, salva, no].forEach", c)

    def test_pulsanti_veri_per_i_gesti(self):
        self.assertIn("var bt = el('div', 'btns'), ok = el('button', 'btn ok', 'Approva')", corpo(self.js, "renderAppr"))
        self.assertIn("'Scarta'", corpo(self.js, "renderBozze"))

    def test_off_casella_con_area_44(self):
        c = corpo(self.js, "loadOff")
        self.assertIn("'hs-chk'", c)
        self.assertIn("cb.type = 'checkbox'", c)
        self.assertIn("aria-label', 'Seleziona '", c)
        self.assertIn("setAttribute('role', 'status')", c)

    def test_scheda_scadenza_da_tastiera(self):
        c = corpo(self.js, "renderScad")
        self.assertIn("keydown", c)
        self.assertIn("aria-hidden", c)                    # l'emoji decorativa non viene letta

    def test_note_status_alert(self):
        self.assertIn("'alert' : 'status'", self.js)


if __name__ == "__main__":
    unittest.main()
