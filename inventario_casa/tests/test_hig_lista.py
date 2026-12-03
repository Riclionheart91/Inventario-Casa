"""Stock, Prodotti, scheda prodotto e pulsante «+»: controlli statici sull'allineamento allo stile iOS (HIG)."""
import os
import re
import unittest

STATIC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "static")


def leggi(n):
    with open(os.path.join(STATIC, n), encoding="utf-8") as f:
        return f.read()


class TCssLista(unittest.TestCase):
    def setUp(self):
        self.css = leggi("hig_lista.css")

    def test_collegato_in_index_dopo_tema(self):
        html = leggi("index.html")
        self.assertIn("hig_lista.css", html)
        self.assertLess(html.index("tema.css"), html.index("hig_lista.css"))

    def test_nessun_px_nei_font_size(self):
        for m in re.finditer(r"font-size:([^;}]*)", self.css):
            self.assertNotRegex(m.group(1), r"\d\s*px", "font-size in px: " + m.group(0))

    def test_niente_altezze_fisse_sul_testo(self):
        for sel in ("#v-stock .item", "#v-prod .item"):
            self.assertIn("min-height:44px", self.css)
        self.assertNotRegex(self.css, r"[^-]height:(4\d|5\d)px;[^}]*overflow:hidden;[^}]*text-overflow")

    def test_aree_di_tocco_44(self):
        self.assertRegex(self.css, r"\.clr\{width:44px;height:44px")
        self.assertIn(".chip::after{content:\"\";position:absolute;inset:-6px", self.css)
        self.assertIn(".sc-fine{grid-column:3;justify-self:end;min-width:44px;min-height:44px", self.css)
        self.assertIn(".rg-az button{min-height:44px;min-width:44px", self.css)
        self.assertIn(".sw-hint button{min-width:44px;min-height:44px}", self.css)

    def test_solo_colori_semantici(self):
        # niente esadecimali: i colori vengono dalle variabili di tema (chiaro/scuro); solo il bianco sul rosso e l'ombra
        senza_sel = re.sub(r"#[A-Za-z][\w-]*", "", self.css)   # toglie gli id dei selettori
        senza_sel = re.sub(r"\(#[^)]*\)", "", senza_sel)
        hexes = set(re.findall(r"#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b", senza_sel))
        self.assertLessEqual(hexes, {"#fff"})

    def test_contrasto_e_movimento_ridotto(self):
        self.assertIn("prefers-contrast:more", self.css)
        self.assertIn("prefers-reduced-motion:reduce", self.css)


class TMarcatura(unittest.TestCase):
    def test_ricerca_e_scheda_in_index(self):
        html = leggi("index.html")
        self.assertEqual(html.count('role="search"'), 2)
        self.assertIn('enterkeyhint="search"', html)
        self.assertIn('id="sc-close" class="sc-fine"', html)
        self.assertRegex(html, r'id="sc-close"[^>]*>Fine<')
        self.assertIn('id="scheda" role="dialog" aria-modal="true"', html)
        self.assertIn('id="fab" class="fab" aria-label="Azioni rapide" aria-haspopup="dialog"', html)

    def test_righe_come_liste_con_azioni_accessibili(self):
        js = leggi("app.js")
        self.assertIn("function voceRiga(", js)
        self.assertIn("setAttribute('role', 'listitem')", js)
        self.assertGreaterEqual(js.count("setAttribute('role', 'list')"), 2)
        self.assertIn("'Carica 1: ' + nome", js)
        self.assertIn("'Scarica 1: ' + nome", js)
        # nome + quantita + stato nell'etichetta della riga
        self.assertIn("', quantità ' + r.qta + ', '", js)
        self.assertIn("'sotto scorta, da comprare'", js)

    def test_azioni_nascoste_ma_con_focus(self):
        css = leggi("hig_lista.css")
        self.assertIn(".rg-az:focus-within", css)
        self.assertIn("class", leggi("app.js"))
        self.assertIn("'sr rg-az'", leggi("app.js"))


if __name__ == "__main__":
    unittest.main()
