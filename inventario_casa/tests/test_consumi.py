"""«Finiranno presto»: previsione di esaurimento dagli scarichi."""
import os, sys, unittest
from datetime import date, timedelta
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.service import Inventory
from app.store import MemoryStore

OGGI = date(2026, 6, 30)


def inv(*movimenti, scorta=1):
    h = ["Barcode", "Tipo", "Location", "Quantità", "Data", "Destinazione", "Categoria_NEW"]
    righe = [[111, t, "Casa", q, (OGGI - timedelta(days=g)).strftime("%d/%m/%Y"), dest, ""] for t, q, g, dest in movimenti]
    return Inventory(MemoryStore({
        "prodotti": [["Barcode", "Prodotto", "Categoria", "Sottocategoria", "Tipo"], [111, "Caffè X", "Dispensa", "Colazione", "Caffè"]],
        "ai_tipi": [["Tipo", "Scorta_min", "Stato"], ["Caffè", scorta, "APPROVATO"]],
        "movimenti": [h] + righe,
    }))


class TPresto(unittest.TestCase):
    def test_stima_i_giorni_rimasti(self):
        # 4 pezzi in 20 giorni = 0,2 al giorno; ne restano 2: circa 10 giorni
        s = inv(("Carico", 6, 40, ""), ("Scarico", 2, 20, ""), ("Scarico", 2, 5, "")).spesa(OGGI)
        self.assertEqual(s["presto"], [{"tipo": "Caffè", "giacenza": 2, "giorni": 10}])
        self.assertEqual(s["voci"], [])

    def test_poco_storico_niente_stima(self):
        self.assertEqual(inv(("Carico", 6, 40, ""), ("Scarico", 4, 20, "")).spesa(OGGI)["presto"], [])
        self.assertEqual(inv(("Carico", 6, 40, ""), ("Scarico", 2, 8, ""), ("Scarico", 2, 5, "")).spesa(OGGI)["presto"], [])

    def test_spostamenti_non_sono_consumi(self):
        s = inv(("Carico", 6, 40, ""), ("Scarico", 2, 20, "Cantina"), ("Scarico", 2, 5, "Cantina")).spesa(OGGI)
        self.assertEqual(s["presto"], [])

    def test_gia_in_lista_non_si_ripete(self):
        s = inv(("Carico", 6, 40, ""), ("Scarico", 2, 20, ""), ("Scarico", 2, 5, ""), scorta=2).spesa(OGGI)
        self.assertEqual(s["presto"], [])
        self.assertEqual(len(s["voci"]), 1)


if __name__ == "__main__":
    unittest.main()
