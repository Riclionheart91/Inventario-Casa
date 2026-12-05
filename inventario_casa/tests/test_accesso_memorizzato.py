"""L'accesso a Home Assistant sulla versione Pages si ricorda: copia in IndexedDB, archivio persistente, niente cancellazione per errori momentanei."""
import pathlib
import unittest

JS = (pathlib.Path(__file__).resolve().parent.parent / "app" / "static" / "trasporto.js").read_text(encoding="utf-8")


class TAccessoMemorizzato(unittest.TestCase):
    def test_archivio_persistente_e_copia(self):
        self.assertIn("navigator.storage.persist", JS)
        self.assertIn("invAutorizzazioni", JS)
        self.assertIn("ripristino", JS)

    def test_solo_il_gettone_revocato_cancella_l_accesso(self):
        self.assertIn("if (e.stato === 400) { salva(null); e.accessoScaduto = true; }", JS)
        self.assertNotIn("e.stato === 401 || e.stato === 403) { salva(null)", JS)

    def test_gettoni_solo_in_locale(self):
        # la copia sta in IndexedDB del browser, mai in cookie (finirebbero sul server di GitHub)
        self.assertNotIn("document.cookie", JS)


if __name__ == "__main__":
    unittest.main()
