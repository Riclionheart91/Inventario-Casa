"""Allineamento iOS di «Movimento +/-» e dell'accesso su GitHub Pages: controlli statici (ruoli aria, controlli, tipografia, aree di tocco)."""
import os, re, unittest

QUI = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(QUI, "..", "app", "static")
PAGES = os.path.join(QUI, "..", "..", "pages")

def leggi(base, n):
    with open(os.path.join(base, n), encoding="utf-8") as f:
        return f.read()

class T(unittest.TestCase):
    def test_gruppi_di_scelta(self):
        h = leggi(STATIC, "index.html")
        for i in ("tipo", "riga", "luogo"):
            self.assertRegex(h, r'id="%s" role="radiogroup" aria-labelledby=' % i)
        js = leggi(STATIC, "app.js")
        self.assertIn("'role', 'radio'", js); self.assertIn("aria-checked", js)

    def test_stepper_quantita(self):
        h = leggi(STATIC, "index.html")
        self.assertIn('class="stepper"', h)
        self.assertRegex(h, r'id="qm"[^>]*aria-label="Diminuisci la quantità"')
        self.assertRegex(h, r'id="qp"[^>]*aria-label="Aumenta la quantità"')
        self.assertRegex(h, r'<output id="qv"[^>]*aria-live="polite"')

    def test_controlli_e_ordine(self):
        h = leggi(STATIC, "index.html")
        self.assertRegex(h, r'<label for="scad">Scadenza')
        self.assertRegex(h, r'id="scad" type="date"')
        self.assertRegex(h, r'id="scad-foto" aria-label=')
        self.assertRegex(h, r'id="scan" class="sq" aria-label=')
        self.assertLess(h.index('id="save"'), h.index('id="cancel"'))   # primario prima, secondario sotto
        for i in ("hint", "scad-nota", "rnote"):
            self.assertRegex(h, r'id="%s"[^>]*role="status"' % i)

    def test_css_senza_px_nei_font_e_tocco(self):
        for base, n in ((STATIC, "hig_mov.css"), (PAGES, "avvio.css")):
            css = leggi(base, n)
            for m in re.finditer(r"font-size:\s*([^;}]+)", css):
                v = m.group(1)
                self.assertTrue("rem" in v or "em" in v or "inherit" in v, (n, v))
        css = leggi(STATIC, "hig_mov.css")
        self.assertRegex(css, r"\.sq\{width:44px;height:44px")
        self.assertIn("min-height:50px", css)
        self.assertIn("prefers-reduced-motion", css); self.assertIn("prefers-contrast", css)
        self.assertIn("hig_mov.css", leggi(STATIC, "index.html"))

    def test_accesso_pages(self):
        js = leggi(PAGES, "avvio.js"); css = leggi(PAGES, "avvio.css")
        self.assertIn("setAttribute('role', 'alert')", js)
        self.assertIn("aria-describedby", js)
        self.assertIn("for', 'av-url'", js)
        self.assertRegex(css, r"\.av-btn\{[^}]*min-height:50px")
        self.assertRegex(css, r"\.av-sec\{min-height:44px")
        self.assertRegex(css, r"input\{[^}]*min-height:44px")
        self.assertIn("34/17", css)   # titolo grande

if __name__ == "__main__":
    unittest.main()
