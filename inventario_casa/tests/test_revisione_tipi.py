import os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.service import Inventory
from app.store import MemoryStore
from app.revisione import Revisione, _dist, _norm


def make(prodotti, categorie=None, tipi=None):
    H = ["Barcode", "Prodotto", "Marca", "Categoria", "Sottocategoria", "Tipo", "Confezione", "Immagine", "Punteggi", "Smaltimento/riciclo"]
    st = MemoryStore({
        "prodotti": [H] + [list(p) + [""] * (len(H) - len(p)) for p in prodotti],
        "categorie": [["Categoria", "Sottocategoria"]] + (categorie or []),
        "movimenti": [["ID_Movimento", "Barcode", "Tipo", "Location", "Quantità", "Prodotto", "Categoria", "Sottocategoria"]],
        "ai_prodotti": [["Barcode", "Prodotto_Attuale", "Tipo", "Nome_Suggerito", "Categoria_Suggerita", "Sottocategoria_Suggerita", "Confidenza", "Fonte", "Stato", "Motivo", "Aggiornato"]],
        "ai_tipi": [["Tipo", "Scorta_min", "Stato", "Note"]] + (tipi or []),
        "bozze": [["ID", "Barcode", "Stato"]],
        "alias": [["Alias", "Principale", "Creato", "Nome"]],
    })
    inv = Inventory(st, ttl=10 ** 6)
    return st, inv, Revisione(inv, percorso=os.path.join(tempfile.mkdtemp(), "rev.json"))


def titoli(r): return [v["titolo"] for v in r.analizza()]


class TestDistanza(unittest.TestCase):
    def test_distanza(self):
        self.assertEqual(_dist("rugu", "ragu", 1), 1)
        self.assertEqual(_dist("pasta", "pasta", 1), 0)
        self.assertGreater(_dist("bibita", "birra", 1), 1)
        self.assertEqual(_norm("Rugú"), "rugu")


class TestRefusi(unittest.TestCase):
    def test_refuso_nome_prodotto(self):
        _, _, r = make([[1111111111116, "Ragù alla bolognese", "A", "Dispensa", "Scatolame", "Rugú"]], [["Dispensa", "Scatolame"]], [["Rugú", 0, "APPROVATO", ""]])
        v = [x for x in r.analizza() if x["id"].startswith("R_") and x["azione"] and x["azione"]["t"] == "unisci"]
        self.assertEqual(len(v), 1); self.assertEqual((v[0]["azione"]["da"], v[0]["azione"]["a"]), ("Rugú", "Ragù"))

    def test_tipo_scritto_bene_non_segnalato(self):
        _, _, r = make([[1111111111116, "Ragù alla bolognese", "A", "Dispensa", "Scatolame", "Ragù"]], [["Dispensa", "Scatolame"]], [["Ragù", 0, "APPROVATO", ""]])
        self.assertFalse([t for t in titoli(r) if "refuso" in t.lower()])

    def test_refuso_tra_due_tipi(self):
        _, _, r = make([[1111111111116, "Zucchero semolato", "A", "D", "S", "Zuchero"], [1111111111123, "Zucchero di canna", "A", "D", "S", "Zucchero"],
                        [1111111111130, "Zucchero a velo", "A", "D", "S", "Zucchero"]], [["D", "S"]], [["Zuchero", 0, "APPROVATO", ""], ["Zucchero", 0, "APPROVATO", ""]])
        v = [x for x in r.analizza() if x["titolo"].startswith("Possibile refuso: ")]
        self.assertEqual(len(v), 1); self.assertEqual(v[0]["azione"]["a"], "Zucchero")   # il piu usato resta

    def test_tipi_diversi_non_confusi(self):
        _, _, r = make([[1111111111116, "Birra", "A", "D", "S", "Birra"], [1111111111123, "Cola", "A", "D", "S", "Bibita"]], [["D", "S"]],
                       [["Birra", 0, "APPROVATO", ""], ["Bibita", 0, "APPROVATO", ""]])
        self.assertFalse([t for t in titoli(r) if "refuso" in t.lower()])


class TestSparsiEDoppie(unittest.TestCase):
    def test_tipo_in_due_sottocategorie(self):
        _, _, r = make([[1111111111116, "Pop", "A", "D", "S1", "Snack"], [1111111111123, "Chips", "A", "D", "S2", "Snack"]], [["D", "S1"], ["D", "S2"]], [["Snack", 0, "APPROVATO", ""]])
        self.assertTrue([t for t in titoli(r) if "più sottocategorie" in t])

    def test_categorie_con_emoji_diverso(self):
        cats = [["🏠 Pulizia Casa", "✨ Superfici"], ["🧹 Pulizia Casa", "✨ Superfici"]]
        _, _, r = make([[1111111111116, "Sgrassatore", "A", "🏠 Pulizia Casa", "✨ Superfici", "Sgrassatore"],
                        [1111111111123, "Spray vetri", "A", "🏠 Pulizia Casa", "✨ Superfici", "Vetri"],
                        [1111111111130, "Panni", "A", "🧹 Pulizia Casa", "✨ Superfici", "Panni"]], cats)
        voci = r.analizza()
        self.assertTrue([v for v in voci if v["titolo"].startswith("Categorie quasi uguali")])
        mosse = [v for v in voci if v["azione"] and v["azione"]["t"] == "categoria"]
        self.assertEqual(len(mosse), 1)
        self.assertEqual((mosse[0]["azione"]["bc"], mosse[0]["azione"]["categoria"]), ("1111111111130", "🏠 Pulizia Casa"))   # si sposta il prodotto della categoria meno usata

    def test_tanti_tipi_singoli(self):
        pr = [[1111111111000 + i, "Prodotto %d" % i, "A", "D", "S", "Tipo%d" % i] for i in range(12)]
        _, _, r = make(pr, [["D", "S"]])
        self.assertTrue([t for t in titoli(r) if "con un solo prodotto" in t])


class TestProposte(unittest.TestCase):
    def setUp(self):
        self.st, self.inv, self.r = make([[1111111111116, "Zafferano", "A", "D", "S", "Zafferano"], [1111111111123, "Vanillina", "A", "D", "S", "Vanillina"]],
                                         [["D", "S"]], [["Zafferano", 2, "APPROVATO", ""], ["Vanillina", 0, "APPROVATO", ""]])

    def test_aggiunge_e_non_ripete(self):
        p = [{"titolo": "Unisci Zafferano in Spezie", "azione": {"t": "unisci", "da": "Zafferano", "a": "Spezie"}},
             {"titolo": "Tipo Dado", "azione": {"t": "tipo", "bc": "1111111111123", "tipo": "Dado"}}]
        self.assertEqual(self.r.aggiungi_proposte(p), {"ok": True, "nuove": 2, "scartate": 0})
        self.assertEqual(self.r.aggiungi_proposte(p)["nuove"], 0)
        self.assertEqual(len(self.r.voci_aperte()), 2)

    def test_scarta_azioni_non_ammesse(self):
        r = self.r.aggiungi_proposte([{"titolo": "x", "azione": {"t": "rifiuta_tipo", "tipo": "Latte"}}, {"titolo": "x", "azione": {"t": "unisci", "da": "A"}},
                                      {"titolo": "", "azione": {"t": "unisci", "da": "A", "a": "B"}}])
        self.assertEqual((r["nuove"], r["scartate"]), (0, 3))

    def test_approvando_si_unisce_e_il_tipo_nuovo_si_crea(self):
        self.r.aggiungi_proposte([{"titolo": "Unisci", "azione": {"t": "unisci", "da": "Zafferano", "a": "Spezie"}}])
        vid = self.r.voci_aperte()[0]["id"]
        self.assertEqual(self.r.decidi(vid, "APPROVA")["stato"], "FATTA")
        prod = {p["Prodotto"]: p["Tipo"] for p in self.inv._dicts("prodotti", True)}
        self.assertEqual(prod["Zafferano"], "Spezie")
        tipi = {t["Tipo"]: t for t in self.inv._dicts("ai_tipi", True)}
        self.assertEqual(tipi["Zafferano"]["Stato"], "RIFIUTATO")
        self.assertIn("Spezie", tipi); self.assertEqual(tipi["Spezie"]["Scorta_min"], 2)   # eredita la scorta

    def test_tipo_singolo_prodotto(self):
        self.r.aggiungi_proposte([{"titolo": "Dado", "azione": {"t": "tipo", "bc": "1111111111123", "tipo": "Dado"}}])
        self.r.decidi(self.r.voci_aperte()[0]["id"], "APPROVA")
        self.assertEqual({p["Prodotto"]: p["Tipo"] for p in self.inv._dicts("prodotti", True)}["Vanillina"], "Dado")


if __name__ == "__main__":
    unittest.main()
