"""«Cosa cucino?»: scelta degli alimenti e controllo della risposta dell'AI."""
import json, os, sys, unittest
from datetime import date, timedelta
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import ai
from app.service import Inventory
from app.store import MemoryStore

OGGI = date(2026, 6, 30)


def inv():
    d = lambda g: (OGGI + timedelta(days=g)).isoformat()
    return Inventory(MemoryStore({
        "prodotti": [["Barcode", "Prodotto"], [1, "Latte"], [2, "Uova"], [3, "Riso"], [4, "Yogurt"], [5, "Pane"]],
        "movimenti": [["Barcode", "Tipo", "Location", "Quantità", "Scadenza"],
                      [1, "Carico", "Casa", 2, d(20)], [2, "Carico", "Casa", 6, d(3)], [3, "Carico", "Cantina", 1, ""],
                      [4, "Carico", "Casa", 1, d(-2)], [5, "Carico", "Casa", 1, ""], [5, "Scarico", "Casa", 1, ""]],
    }))


def risposta(ricette):
    return lambda *a: {"candidates": [{"content": {"parts": [{"text": json.dumps({"ricette": ricette})}]}}]}


class TRicette(unittest.TestCase):
    def test_prima_chi_scade_prima_senza_scaduti_ne_finiti(self):
        r = inv().per_ricette(oggi=OGGI)
        self.assertEqual([(a["nome"], a["giorni"]) for a in r["alimenti"]], [("Uova", 3), ("Latte", 20), ("Riso", None)])
        self.assertEqual(r["scaduti"], 1)

    def test_usa_solo_cio_che_ce(self):
        post = risposta([{"titolo": "Frittata", "minuti": 10, "porzioni": 2, "usa": ["uova", "Tartufo"], "manca": ["Cipolla"], "passi": ["Cuoci."]},
                         {"titolo": "Inventata", "usa": ["Aragosta"], "passi": ["x"]}])
        r = ai.ricette([{"nome": "Uova", "qta": 6, "giorni": 3}], "", 0, "k", post=post)
        self.assertEqual(len(r), 1)
        self.assertEqual((r[0]["usa"], r[0]["manca"]), (["Uova"], ["Cipolla"]))

    def test_senza_chiave_o_risposta_inutile(self):
        al = [{"nome": "Uova", "qta": 1, "giorni": None}]
        self.assertIsNone(ai.ricette(al, "", 0, ""))
        self.assertIsNone(ai.ricette(al, "", 0, "k", post=risposta([])))


if __name__ == "__main__":
    unittest.main()
