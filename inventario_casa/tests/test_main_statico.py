import ast
import os
import unittest

MAIN = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "main.py")


class TMainStatico(unittest.TestCase):
    """main.py non si importa nei test (manca FastAPI): controlli sul testo."""

    def test_nessuna_funzione_richiama_se_stessa_per_errore(self):
        alb = ast.parse(open(MAIN, encoding="utf-8").read())
        for f in [n for n in alb.body if isinstance(n, ast.FunctionDef)]:
            chiamate = [c for c in ast.walk(f) if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id == f.name]
            # le funzioni di cache (inv, off_, ...) non si richiamano; solo_lettura in particolare non deve farlo
            if f.name == "solo_lettura":
                self.assertEqual(chiamate, [], "solo_lettura() richiama se stessa")

    def test_mount_statico_per_ultimo(self):
        righe = [r for r in open(MAIN, encoding="utf-8").read().splitlines() if r.strip()]
        self.assertTrue(righe[-1].startswith('app.mount("/"'))

    def test_statici_con_no_cache(self):
        t = open(MAIN, encoding="utf-8").read()
        self.assertIn('r.headers["Cache-Control"] = "no-cache"', t)
        self.assertIn("immutable", t)      # i file con ?v=... si tengono a lungo: cambiano solo a ogni release


class TControllo(unittest.TestCase):
    """Schermata Controllo (0.35.0): il menu, la sezione e gli stili ci sono, e non si svuota l'elenco in memoria dopo un salvataggio."""
    STATIC = os.path.join(os.path.dirname(MAIN), "static")

    def _leggi(self, n):
        return open(os.path.join(self.STATIC, n), encoding="utf-8").read()

    def test_menu_e_sezione(self):
        self.assertIn("['ctrl', 'Controllo'", self._leggi("app.js"))
        self.assertIn('id="v-ctrl"', self._leggi("index.html"))
        self.assertIn(".ct-b", self._leggi("ios2.css"))

    def test_un_solo_movimento_per_riga_e_niente_azzera_cache(self):
        js = self._leggi("app.js"); a = js.index("function ctrlScrivi"); b = js.index("function ctrlSalvaTutto")
        blocco = js[a:b]
        self.assertIn("Math.abs(d)", blocco)           # la differenza netta in una sola richiesta
        self.assertNotIn("azzeraCache()", blocco)      # svuoterebbe st.stock e quindi ricerca e filtri


    def test_annulla_dentro_la_finestra(self):
        js = self._leggi("app.js"); self.assertIn("function ctrlAnnulla", js); self.assertIn("CTRL_ATTESA = 1200", js)
        a = js.index("function ctrlAnnulla"); self.assertIn("clearTimeout(p.t)", js[a:a + 400])


    def test_controllo_fuori_dal_menu_e_con_pulsante_nelle_impostazioni(self):
        js = self._leggi("app.js")
        self.assertIn("var SECONDARIE = ['imp', 'ctrl', 'bozze', 'off']", js)    # niente scheda in basso: si aprono dall'ingranaggio e dalle Impostazioni
        self.assertIn("show('ctrl')", js)                                        # pulsante in Impostazioni
        self.assertIn("Apri l\\'inventario", js)

    def test_raggruppato_per_categoria_e_sottocategoria(self):
        js = self._leggi("app.js")
        self.assertIn("function ctrlGrp", js); self.assertIn("'ct-sub'", js); self.assertIn("'ct-tipo'", js)

    def test_endpoint_proposte(self):
        t = open(MAIN, encoding="utf-8").read()
        self.assertIn('@app.post("/api/revisione/proposte")', t); self.assertIn("from typing import List", t)


    def test_nomi_leggibili(self):
        css = self._leggi("ios2.css")
        self.assertIn("-webkit-line-clamp:3", css)            # il nome va a capo, non si taglia con «…»
        self.assertIn("#ctrl-list{padding-bottom", css)        # l'ultima riga non finisce sotto il menu


if __name__ == "__main__":
    unittest.main()
