"""Allineamento iOS di Impostazioni, Controllo inventario, fogli e accessibilita trasversale: controlli statici sui file."""
import os
import re
import unittest

STATIC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "static")


def leggi(n):
    with open(os.path.join(STATIC, n), encoding="utf-8") as f:
        return f.read()


def luminanza(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrasto(a, b):
    x, y = sorted((luminanza(a), luminanza(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def variabili(blocco):
    return dict(re.findall(r"(--[a-z0-9]+):(#[0-9a-fA-F]{3,6})", blocco))


class TContrasto(unittest.TestCase):
    def temi(self):
        scuro = variabili(re.search(r"^:root\{([^}]*)\}", leggi("ios.css"), re.M).group(1))
        chiaro = variabili(re.search(r"^:root\[data-tema=chiaro\]\{([^}]*)\}", leggi("tema.css"), re.M).group(1))
        auto = variabili(re.search(r"^:root\[data-tema=auto\]\{([^}]*)\}", leggi("tema.css"), re.M).group(1))
        return {"scuro": scuro, "chiaro": chiaro, "auto-chiaro": auto}

    def test_testo_secondario_almeno_4_5(self):
        for nome, v in self.temi().items():
            for sfondo in ("--bg", "--s1", "--s3"):
                for testo in ("--mut", "--tx2"):
                    self.assertGreaterEqual(contrasto(v[testo], v[sfondo]), 4.5, "%s %s su %s" % (nome, testo, sfondo))

    def test_rosso_distintivo_leggibile_come_testo(self):
        for nome, v in self.temi().items():
            for sfondo in ("--bg", "--s1"):
                self.assertGreaterEqual(contrasto(v["--acc"], v[sfondo]), 4.5, "%s --acc su %s" % (nome, sfondo))
            self.assertTrue(v["--acc"].lower().startswith(("#cf", "#fc")), "il rosso resta il rosso distintivo")

    def test_avviso_e_ok_come_testo_su_chiaro(self):
        v = self.temi()["chiaro"]
        for k in ("--warn", "--ok"):
            self.assertGreaterEqual(contrasto(v[k], v["--bg"]), 4.5, k)

    def test_temi_chiaro_e_automatico_uguali(self):
        t = self.temi()
        self.assertEqual(t["chiaro"], t["auto-chiaro"])

    def test_etichetta_scheda_attiva_scuro(self):
        css = leggi("hig_imp.css")
        col = re.search(r":root\{--acc-nav:(#[0-9a-fA-F]{6})\}", css).group(1)
        self.assertGreaterEqual(contrasto(col, "#1E2A44"), 4.5)

    def test_contrasto_alto_e_movimento_ridotto(self):
        css = leggi("hig_imp.css")
        self.assertIn("prefers-contrast:more", css)
        self.assertIn("prefers-reduced-motion:reduce", css)
        self.assertIn(":focus-visible", css)


class TStile(unittest.TestCase):
    def test_nessun_px_nei_font_size(self):
        css = leggi("hig_imp.css")
        self.assertEqual(re.findall(r"font-size:[^;}]*\d\s*px", css), [])

    def test_aree_di_tocco_44(self):
        css = leggi("hig_imp.css")
        for sel in (".imp-sw{", ".imp-stb{", ".ct-b{", ".imp-back{", ".imp-sel{", ".imp-row{"):
            riga = [r for r in css.splitlines() if r.startswith(sel)]
            self.assertTrue(riga, sel)
            self.assertRegex(riga[0], r"(min-)?height:44px|min-height:44px", sel)
        self.assertIn(".ct-ann::after", css)
        self.assertIn("#ctrl-chips .chip::after", css)

    def test_segmentato_e_select_nel_codice(self):
        js = leggi("app.js")
        self.assertIn("x.opzioni.length <= 4", js)
        self.assertIn("el('select', 'imp-sel')", js)


class TAccessibilita(unittest.TestCase):
    def test_interruttore_role_switch(self):
        js = leggi("app.js")
        self.assertIn("setAttribute('role', 'switch')", js)
        self.assertIn("setAttribute('aria-checked'", js)
        self.assertIn("aria-labelledby", js)

    def test_stepper_con_nomi(self):
        js = leggi("app.js")
        self.assertIn("'Diminuisci: ' + x.et", js)
        self.assertIn("'Aumenta: ' + x.et", js)

    def test_fogli_dialog_modali_con_titolo(self):
        app = leggi("app.js")
        cod = leggi("imp_cod.js")
        self.assertIn("bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'pick-tit')", app)
        self.assertIn("setAttribute('aria-labelledby', 'coda-tit')", app)
        self.assertEqual(len(re.findall(r"setAttribute\('aria-modal', 'true'\)", cod)), 2)
        self.assertIn("'etic-tit'", cod)
        self.assertIn("'chat-tit'", cod)
        self.assertEqual(cod.count("el('button', 'sq fine', 'Fine')"), 2)

    def test_gruppi_con_intestazione(self):
        js = leggi("app.js")
        self.assertIn("setAttribute('role', 'heading'); gt.setAttribute('aria-level', '2')", js)

    def test_controllo_nome_quantita(self):
        js = leggi("app.js")
        self.assertIn("'Quantità di ' + r.nome + ': ' + q", js)

    def test_ingranaggio_e_barra(self):
        html = leggi("index.html")
        self.assertIn('<nav id="nav" aria-label="Sezioni">', html)
        self.assertIn('id="imp-btn" aria-label="Impostazioni"', html)
        self.assertIn("hig_imp.css", html)

    def test_fogli_js_chiusura_e_focus(self):
        js = leggi("fogli.js")
        for t in ("Escape", "prefers-reduced-motion", "focus({ preventScroll: true })", ".sc-bar .sq"):
            self.assertIn(t, js)


if __name__ == "__main__":
    unittest.main()
