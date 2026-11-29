"""Revisione a tappeto del catalogo: ogni sei mesi (o a richiesta) cerca incongruenze e le mette in «Da fare».
Non scrive sul foglio: salva le voci in un file di stato; il foglio cambia solo quando una voce viene approvata."""
import hashlib
import json
import os
import re
import tempfile
import threading
import unicodedata
from datetime import datetime, timedelta
from typing import Callable, Dict, List, Optional

from .emoji import con_emoji
from .service import elenco_prodotti, SH_AIT, SH_MOV, SH_PROD, SH_CAT, nbc, data_it, _num

GIORNI = 182          # circa sei mesi (predefinito: l'impostazione «rev_mesi» lo cambia)


def giorni_revisione() -> int:
    try:
        from .impostazioni import imp
        return max(30, int(round(int(imp().get("rev_mesi", 6)) * 30.4)))
    except Exception:
        return GIORNI
MAX_AI = 20           # prodotti senza tipo per i quali si chiede un suggerimento all'AI, a ogni revisione
MAX_ELENCO = 15
LOTTO_CAT = 40        # prodotti per ogni domanda all'AI sulla categoria
MAX_CAT = 3000        # tutti i prodotti, a gruppi (limite di sicurezza)
FERMI_GIORNI = 365


def _chiave(t: str) -> str:
    s = unicodedata.normalize("NFD", str(t or "").lower())
    s = "".join(c for c in s if c.isalnum())
    return s[:-1] if len(s) > 4 and s[-1] in "ieoa" else s


def _norm(t: str) -> str:
    """Minuscolo, senza accenti ne simboli: «Rugú» e «Ragù» differiscono per una sola lettera."""
    x = unicodedata.normalize("NFD", str(t or "").lower())
    return "".join(c for c in x if c.isalnum())


def _dist(a: str, b: str, massimo: int = 2) -> int:
    """Distanza di Levenshtein, con uscita anticipata oltre `massimo`."""
    if abs(len(a) - len(b)) > massimo:
        return massimo + 1
    prec = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prec[j] + 1, cur[j - 1] + 1, prec[j - 1] + (ca != cb)))
        if min(cur) > massimo:
            return massimo + 1
        prec = cur
    return prec[-1]


AZIONI_PROPOSTE = {"tipo": ("bc", "tipo"), "unisci": ("da", "a"), "categoria": ("bc", "categoria", "sotto")}   # cio che si puo proporre dall'esterno


class Revisione:
    def __init__(self, inv, suggerisci: Optional[Callable] = None, arricchisci: Optional[Callable] = None, controlla: Optional[Callable] = None, generalizza: Optional[Callable] = None, percorso: str = "",
                 oggi: Callable = datetime.now):
        self.inv, self.suggerisci, self.arricchisci, self.controlla, self.generalizza, self.oggi = inv, suggerisci, arricchisci, controlla, generalizza, oggi
        self.percorso = percorso or os.path.join(os.environ.get("DATA_DIR") or ("/data" if os.path.isdir("/data") else tempfile.gettempdir()),
                                                 "revisione.json")
        self._lock = threading.Lock()

    # --- stato su file ---------------------------------------------------
    def _leggi(self) -> dict:
        try:
            with open(self.percorso, encoding="utf-8") as f:
                d = json.load(f)
            return d if isinstance(d, dict) else {}
        except Exception:
            return {}

    def _salva(self, d: dict) -> None:
        try:
            tmp = self.percorso + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False)
            os.replace(tmp, self.percorso)
        except Exception:
            pass

    def stato(self) -> dict:
        d = self._leggi()
        aperte = [v for v in d.get("voci", []) if v.get("stato") == "APERTA"]
        return {"ultima": d.get("ultima", ""), "aperte": len(aperte), "in_corso": self._lock.locked(), "dovuta": self.dovuta(),
                "riepilogo": d.get("riepilogo", "")}

    def dovuta(self) -> bool:
        u = self._leggi().get("ultima", "")
        try:
            return self.oggi().date() - datetime.strptime(u, "%Y-%m-%d").date() >= timedelta(days=giorni_revisione())
        except Exception:
            return True   # mai fatta

    def voci_aperte(self) -> List[dict]:
        out = []
        for v in self._leggi().get("voci", []):
            if v.get("stato") == "APERTA":
                out.append({"id": v["id"], "gruppo": "Revisione", "genere": "R", "titolo": v["titolo"], "prima": v.get("prima", ""),
                            "dopo": v.get("dopo", ""), "motivo": v.get("motivo", ""), "sicurezza": None, "info": not v.get("azione"),
                            "etichetta": v.get("etichetta", ""), "campi": {}, "prodotti": v.get("prodotti", [])})
        return out

    # --- analisi -----------------------------------------------------------
    def _voce(self, tipo: str, chiave: str, titolo: str, dopo: str = "", motivo: str = "", prima: str = "", azione: Optional[dict] = None,
              etichetta: str = "", prodotti: Optional[List[dict]] = None) -> dict:
        i = "R_" + hashlib.sha1((tipo + "|" + chiave).encode("utf-8")).hexdigest()[:10]
        return {"id": i, "titolo": titolo, "prima": prima, "dopo": dopo, "motivo": motivo, "azione": azione, "etichetta": etichetta, "stato": "APERTA",
                "prodotti": elenco_prodotti(prodotti or [])}

    def _elenco(self, xs: List[str]) -> str:
        xs = [x for x in xs if x]
        return ", ".join(xs[:MAX_ELENCO]) + (" … (+%d)" % (len(xs) - MAX_ELENCO) if len(xs) > MAX_ELENCO else "")

    def analizza(self) -> List[dict]:
        inv = self.inv
        prodotti = inv._dicts(SH_PROD, True)
        tipi_righe = inv._dicts(SH_AIT, True)
        movimenti = inv._dicts(SH_MOV, True)
        voci: List[dict] = []
        ha_tipo = "Tipo" in inv._rows(SH_PROD, True)[0]
        # prodotti per tipo
        per_tipo: Dict[str, List[dict]] = {}
        senza_tipo, visti, doppi, non_validi = [], {}, [], []
        for p in prodotti:
            k = nbc(p.get("Barcode"))
            nome = str(p.get("Prodotto", "") or "").strip() or "(senza nome)"
            if not k or len(k) < 6:
                non_validi.append("%s (%s)" % (nome, str(p.get("Barcode", "")) or "vuoto"))
                continue
            if k in visti:
                doppi.append("%s / %s (%s)" % (visti[k], nome, k))
            visti[k] = nome
            t = str(p.get("Tipo", "") or "").strip()
            if t:
                per_tipo.setdefault(t.casefold(), []).append(p)
            else:
                senza_tipo.append((k, nome, str(p.get("Marca", "") or "")))
        # 1) prodotti senza tipo: l'AI ne suggerisce uno
        if senza_tipo and ha_tipo:
            fatti = 0
            cats, tipi = inv.categorie(), inv.tipi()
            for k, nome, marca in senza_tipo:
                if not self.suggerisci or fatti >= MAX_AI:
                    break
                fatti += 1
                try:
                    s = self.suggerisci(nome, marca, "", cats, tipi)
                except Exception:
                    s = None
                if s and s.get("tipo"):
                    voci.append(self._voce("tipo", k, "Tipo mancante: %s" % nome, dopo="Tipo %s" % s["tipo"], prima="Nessun tipo",
                                           motivo="proposto dall'AI" + (" (tipo nuovo, scorta 0)" if s.get("tipo_nuovo") else ""),
                                           azione={"t": "tipo", "bc": k, "tipo": s["tipo"]}, etichetta="Imposta il tipo",
                                           prodotti=[p for p in prodotti if nbc(p.get("Barcode")) == k]))
            resto = len(senza_tipo) - sum(1 for v in voci if v["id"].startswith("R_") and v["azione"] and v["azione"].get("t") == "tipo")
            if resto > 0:
                voci.append(self._voce("tipo_info", "n", "%d prodotti senza tipo" % resto,
                                       motivo="Aprili dalla scheda e scegli il tipo dal menu, oppure lancia di nuovo la revisione: " +
                                       self._elenco([n for _, n, _ in senza_tipo]),
                                       prodotti=[p for p in prodotti if nbc(p.get("Barcode")) in {k for k, _, _ in senza_tipo}]))
        # 1b) tipo troppo specifico (coincide col nome del prodotto): l'AI propone la famiglia
        if self.generalizza and ha_tipo:
            from .ai import _n
            usati = {k: len(v) for k, v in per_tipo.items()}
            sosp = []
            for k, ps in per_tipo.items():
                for p in ps:
                    nome = _n(p.get("Prodotto", "")); t = _n(p.get("Tipo", ""))
                    if t and nome and usati.get(k, 0) <= 2 and (t in nome or nome in t):
                        sosp.append({"bc": nbc(p.get("Barcode")), "nome": str(p.get("Prodotto", "") or "").strip(), "tipo": str(p.get("Tipo", "")).strip(),
                                     "categoria": str(p.get("Categoria", "") or "").strip(), "sotto": str(p.get("Sottocategoria", "") or "").strip()})
            sosp = sosp[:MAX_CAT]
            elenco_tipi = inv.tipi()
            for i in range(0, len(sosp), LOTTO_CAT):
                try:
                    res = self.generalizza(sosp[i:i + LOTTO_CAT], elenco_tipi) or []
                except Exception:
                    res = []
                att = {x["bc"]: x for x in sosp}
                for x in res:
                    a = att.get(x["bc"], {})
                    voci.append(self._voce("tipo_gen", "%s>%s" % (x["bc"], x["tipo"]), "Tipo troppo specifico: %s" % a.get("nome", x["bc"]),
                                           prima="Tipo %s" % a.get("tipo", ""), dopo="Tipo %s" % x["tipo"],
                                           motivo="Il tipo è la famiglia di prodotti, non il singolo prodotto." + (" (tipo nuovo, scorta 0)" if x.get("nuovo") else ""),
                                           azione={"t": "tipo", "bc": x["bc"], "tipo": x["tipo"]}, etichetta="Cambia il tipo",
                                           prodotti=[p for p in prodotti if nbc(p.get("Barcode")) == x["bc"]]))
        # 1c) lo stesso prodotto con due codici: si unisce tenendo i due codici (il secondo resta come alias)
        tot_pz: Dict[str, float] = {}
        for e in inv.stock():
            tot_pz[str(nbc(e["barcode"]))] = tot_pz.get(str(nbc(e["barcode"])), 0) + e["qta"]
        gdoppi: Dict[str, List[dict]] = {}
        for p in prodotti:
            kk = nbc(p.get("Barcode"))
            nm = _chiave(p.get("Prodotto"))
            if kk and len(nm) >= 3:
                gdoppi.setdefault("|".join([nm, _chiave(p.get("Marca")), _chiave(p.get("Confezione"))]), []).append(p)
        for gr in gdoppi.values():
            if len(gr) < 2:
                continue
            gr = sorted(gr, key=lambda p: (-sum(1 for x in p.values() if str(x or "").strip()), -tot_pz.get(nbc(p.get("Barcode")), 0), nbc(p.get("Barcode"))))
            for altro in gr[1:]:
                ka, kd = nbc(gr[0].get("Barcode")), nbc(altro.get("Barcode"))
                voci.append(self._voce("prod_doppio", kd + ">" + ka, "Stesso prodotto con due codici: %s" % str(gr[0].get("Prodotto", "")).strip(),
                                       prima="Codici %s e %s" % (kd, ka), dopo="Unisci in %s (l'altro codice resta come alias)" % ka,
                                       motivo="Stessi nome, marca e confezione. Giacenze e movimenti di %s passano a %s." % (kd, ka),
                                       azione={"t": "unisci_prodotti", "da": kd, "a": ka}, etichetta="Unisci i prodotti",
                                       prodotti=[gr[0], altro]))
        # 2) tipi quasi uguali da unire
        attivi = [str(t.get("Tipo", "") or "").strip() for t in tipi_righe
                  if str(t.get("Tipo", "") or "").strip() and str(t.get("Stato", "")).upper() != "RIFIUTATO"]
        gruppi: Dict[str, List[str]] = {}
        for t in attivi:
            gruppi.setdefault(_chiave(t), []).append(t)
        for key, ts in gruppi.items():
            ts = sorted(set(ts), key=lambda x: (-len(per_tipo.get(x.casefold(), [])), x))
            for altro in ts[1:]:
                voci.append(self._voce("unisci", altro + ">" + ts[0], "Tipi simili: %s e %s" % (altro, ts[0]), prima=altro, dopo="Unisci in %s" % ts[0],
                                       motivo="%d prodotti passerebbero a «%s»." % (len(per_tipo.get(altro.casefold(), [])), ts[0]),
                                       azione={"t": "unisci", "da": altro, "a": ts[0]}, etichetta="Unisci",
                                       prodotti=per_tipo.get(altro.casefold(), [])))
        # 2b) refusi: un tipo quasi uguale a un altro, oppure a una parola del nome dei suoi stessi prodotti
        usati = lambda t: len(per_tipo.get(t.casefold(), []))
        rifiutati = {str(t.get("Tipo", "") or "").strip().casefold() for t in tipi_righe if str(t.get("Stato", "")).upper() == "RIFIUTATO"}
        unici = sorted(set(attivi) | {str(p.get("Tipo", "") or "").strip() for p in prodotti if str(p.get("Tipo", "") or "").strip() and str(p.get("Tipo", "")).strip().casefold() not in rifiutati})   # anche i tipi usati dai prodotti ma non nel foglio dei tipi
        for i, a in enumerate(unici):
            for b in unici[i + 1:]:
                na, nb2 = _norm(a), _norm(b)
                if na == nb2 or _chiave(a) == _chiave(b) or min(len(na), len(nb2)) < 5 or _dist(na, nb2, 1) > 1:
                    continue
                da, verso = (a, b) if (usati(a), a) <= (usati(b), b) else (b, a)
                voci.append(self._voce("refuso", da + ">" + verso, "Possibile refuso: %s e %s" % (a, b), prima=da, dopo="Unisci in %s" % verso,
                                       motivo="Nomi quasi uguali: %d prodotti passerebbero a «%s»." % (usati(da), verso),
                                       azione={"t": "unisci", "da": da, "a": verso}, etichetta="Unisci", prodotti=per_tipo.get(da.casefold(), [])))
        for t in unici:
            nt = _norm(t)
            if len(nt) < 4 or " " in t.strip() or not per_tipo.get(t.casefold()):
                continue
            ps = per_tipo[t.casefold()]
            if any(nt in _norm(p.get("Prodotto", "")) for p in ps):
                continue    # il tipo compare nel nome di un prodotto: scritto bene
            vicine: Dict[str, int] = {}
            for p in ps:
                for w in re.split(r"[^\w]+", str(p.get("Prodotto", "") or "")):
                    nw = _norm(w)
                    if len(nw) >= 4 and nw != nt and _dist(nw, nt, 1 if len(nt) < 6 else 2) <= (1 if len(nt) < 6 else 2):
                        vicine[w[:1].upper() + w[1:].lower()] = vicine.get(w[:1].upper() + w[1:].lower(), 0) + 1
            if vicine and not any(x.casefold() == k.casefold() for x in attivi for k in vicine if x.casefold() != t.casefold()):
                w = sorted(vicine.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
                voci.append(self._voce("refuso", t + ">" + w, "Possibile refuso nel tipo: %s" % t, prima=t, dopo="Correggi in %s" % w,
                                       motivo="Nel nome dei suoi prodotti compare «%s», quasi uguale al tipo." % w,
                                       azione={"t": "unisci", "da": t, "a": w}, etichetta="Correggi", prodotti=ps))
        # 2c) un tipo sparso in piu sottocategorie
        sparsi: Dict[str, set] = {}
        for p in prodotti:
            t = str(p.get("Tipo", "") or "").strip()
            if t and str(p.get("Sottocategoria", "") or "").strip():
                sparsi.setdefault(t, set()).add("%s › %s" % (str(p.get("Categoria", "") or "").strip(), str(p.get("Sottocategoria", "") or "").strip()))
        sp = ["%s: %s" % (t, " | ".join(sorted(v))) for t, v in sorted(sparsi.items()) if len(v) > 1]
        if sp:
            voci.append(self._voce("tipo_sparso", "n", "%d tipi presenti in più sottocategorie" % len(sp),
                                   motivo="Può essere giusto (pasta fresca e secca), ma spesso è un tipo troppo generico o un prodotto nella sottocategoria sbagliata. " + self._elenco(sp)))
        # 2d) categorie che differiscono solo per l'emoji o le maiuscole
        cats_n: Dict[str, List[dict]] = {}
        for c in inv.categorie():
            cats_n.setdefault(_chiave(c["categoria"]), []).append(c)
        conta_cat: Dict[str, int] = {}
        for p in prodotti:
            k = str(p.get("Categoria", "") or "").strip()
            conta_cat[k] = conta_cat.get(k, 0) + 1
        for key, cs in cats_n.items():
            if not key or len(cs) < 2:
                continue
            cs = sorted(cs, key=lambda c: (-conta_cat.get(c["categoria"], 0), c["categoria"]))
            princ = cs[0]
            sotto_p = {_chiave(x): x for x in princ["sottocategorie"]}
            voci.append(self._voce("cat_doppie", key, "Categorie quasi uguali: " + " e ".join(c["categoria"] for c in cs),
                                   motivo="Differiscono solo per l'emoji o le maiuscole: i prodotti si dividono tra le due. Sotto trovi una proposta per ogni prodotto da spostare in «%s»." % princ["categoria"]))
            for c in cs[1:]:
                for p in prodotti:
                    if str(p.get("Categoria", "") or "").strip() != c["categoria"] or not nbc(p.get("Barcode")):
                        continue
                    sc = sotto_p.get(_chiave(str(p.get("Sottocategoria", "") or "")))
                    if sc:
                        voci.append(self._voce("cat_doppie_p", nbc(p.get("Barcode")), "Categoria doppia: %s" % str(p.get("Prodotto", "") or nbc(p.get("Barcode"))),
                                               prima="%s › %s" % (c["categoria"], p.get("Sottocategoria", "")), dopo="%s › %s" % (princ["categoria"], sc),
                                               motivo="Stessa categoria scritta in due modi.", azione={"t": "categoria", "bc": nbc(p.get("Barcode")), "categoria": princ["categoria"], "sotto": sc},
                                               etichetta="Sposta", prodotti=[p]))
        # 2e) tanti tipi con un solo prodotto: forse mancano delle famiglie
        singoli = sorted(t for t in unici if usati(t) == 1)
        if len(singoli) >= 10:
            voci.append(self._voce("tipi_singoli", "n", "%d tipi con un solo prodotto" % len(singoli),
                                   motivo="Valuta di accorparli in famiglie (per esempio più spezie in «Spezie»): nell'elenco di Controllo i gruppi sarebbero meno e più utili. " + self._elenco(singoli)))
        # 3) tipi approvati senza prodotti
        for t in tipi_righe:
            nome = str(t.get("Tipo", "") or "").strip()
            if ha_tipo and nome and str(t.get("Stato", "")).upper() == "APPROVATO" and not per_tipo.get(nome.casefold()):
                voci.append(self._voce("vuoto", nome, "Tipo senza prodotti: %s" % nome, dopo="Rifiuta il tipo",
                                       motivo="Nessun prodotto lo usa. Se serve di nuovo, lo ricrea l'AI o lo scegli dal menu.",
                                       azione={"t": "rifiuta_tipo", "tipo": nome}, etichetta="Rifiuta il tipo"))
        # 5) dati mancanti
        nimg = sum(1 for p in prodotti if nbc(p.get("Barcode")) and not str(p.get("Immagine", "") or "").strip())
        nmar = sum(1 for p in prodotti if nbc(p.get("Barcode")) and not str(p.get("Marca", "") or "").strip())
        ncon = sum(1 for p in prodotti if nbc(p.get("Barcode")) and not str(p.get("Confezione", "") or "").strip())
        npun = sum(1 for p in prodotti if nbc(p.get("Barcode")) and not str(p.get("Punteggi", "") or "").strip())
        nsma = sum(1 for p in prodotti if nbc(p.get("Barcode")) and not str(p.get("Smaltimento/riciclo", "") or "").strip())
        if nimg or nmar or ncon or npun or nsma:
            voci.append(self._voce("incompleti", "n", "Dati mancanti: %d senza immagine · %d senza marca · %d senza confezione · %d senza punteggi · %d senza riciclo" % (nimg, nmar, ncon, npun, nsma),
                                   motivo="L'arricchimento cerca i campi vuoti negli archivi dei codici a barre e, se non li trova, con l'AI su Google (non tocca quelli già compilati).",
                                   azione={"t": "arricchisci"} if self.arricchisci else None, etichetta="Avvia l'arricchimento",
                                   prodotti=[p for p in prodotti if nbc(p.get("Barcode")) and not all(str(p.get(c, "") or "").strip() for c in
                                             ("Immagine", "Marca", "Confezione", "Punteggi", "Smaltimento/riciclo"))]))
        # 5b) categoria sbagliata: l'AI guarda i prodotti a gruppi
        if self.controlla:
            cats = inv.categorie()
            pr = [{"bc": nbc(p.get("Barcode")), "nome": str(p.get("Prodotto", "") or "").strip(), "marca": str(p.get("Marca", "") or "").strip(),
                   "categoria": str(p.get("Categoria", "") or "").strip(), "sotto": str(p.get("Sottocategoria", "") or "").strip()}
                  for p in prodotti if nbc(p.get("Barcode")) and str(p.get("Prodotto", "") or "").strip()][:MAX_CAT]
            nomi = {x["bc"]: x["nome"] for x in pr}
            att = {x["bc"]: x for x in pr}
            for i in range(0, len(pr), LOTTO_CAT):
                try:
                    res = self.controlla(pr[i:i + LOTTO_CAT], cats) or []
                except Exception:
                    res = []
                for x in res:
                    a = att.get(x["bc"], {})
                    voci.append(self._voce("categoria", "%s>%s>%s" % (x["bc"], x["categoria"], x["sottocategoria"]), "Categoria da controllare: %s" % nomi.get(x["bc"], x["bc"]),
                                           prima="%s › %s" % (a.get("categoria", ""), a.get("sotto", "")),
                                           dopo="%s › %s" % (x["categoria"], x["sottocategoria"]), motivo=x.get("motivo") or "proposto dall'AI",
                                           azione={"t": "categoria", "bc": x["bc"], "categoria": x["categoria"], "sotto": x["sottocategoria"]},
                                           etichetta="Sposta", prodotti=[p for p in prodotti if nbc(p.get("Barcode")) == x["bc"]]))
        # 5c) nomi di categorie e sottocategorie senza emoji (o senza spazio dopo l'emoji)
        for c in inv.categorie():
            nuovo = con_emoji(c["categoria"])
            if nuovo != c["categoria"]:
                voci.append(self._voce("emoji", c["categoria"], "Categoria senza emoji: %s" % c["categoria"], prima=c["categoria"], dopo=nuovo,
                                       motivo="Ogni categoria e sottocategoria ha un'emoji. Il nome cambia anche su prodotti e movimenti.",
                                       azione={"t": "emoji", "cat": c["categoria"], "sub": "", "nuovo": nuovo}, etichetta="Aggiungi l'emoji",
                                       prodotti=[p for p in prodotti if str(p.get("Categoria", "") or "").strip() == c["categoria"]]))
            for s in c["sottocategorie"]:
                nuovo = con_emoji(s)
                if nuovo != s:
                    voci.append(self._voce("emoji", c["categoria"] + ">" + s, "Sottocategoria senza emoji: %s" % s, prima="%s › %s" % (c["categoria"], s),
                                           dopo="%s › %s" % (c["categoria"], nuovo),
                                           motivo="Ogni categoria e sottocategoria ha un'emoji. Il nome cambia anche su prodotti e movimenti.",
                                           azione={"t": "emoji", "cat": c["categoria"], "sub": s, "nuovo": nuovo}, etichetta="Aggiungi l'emoji",
                                           prodotti=[p for p in prodotti if str(p.get("Categoria", "") or "").strip() == c["categoria"]
                                                     and str(p.get("Sottocategoria", "") or "").strip() == s]))
        # 6) sottocategorie senza prodotti
        usate = {(str(p.get("Categoria", "") or "").strip().casefold(), str(p.get("Sottocategoria", "") or "").strip().casefold()) for p in prodotti}
        vuote = ["%s › %s" % (c["categoria"], s) for c in inv.categorie() for s in c["sottocategorie"]
                 if (c["categoria"].casefold(), s.casefold()) not in usate]
        if vuote:
            voci.append(self._voce("sotto_vuote", "n", "%d sottocategorie senza prodotti" % len(vuote),
                                   motivo="Da togliere dal foglio «categorie» se non servono più: " + self._elenco(vuote)))
        # 7) codici a barre
        if non_validi:
            voci.append(self._voce("codici", "nv", "%d codici a barre non validi" % len(non_validi), motivo=self._elenco(non_validi)))
        if doppi:
            voci.append(self._voce("doppi", "d", "%d codici a barre doppi" % len(doppi), motivo=self._elenco(doppi)))
        # 8) giacenze strane e prodotti fermi
        anomale = ["%s: %s a %s" % (e["nome"] or e["barcode"], e["qta"], e["luogo"]) for e in inv._stock(zeri=True) if e["qta"] < 0 or e["qta"] >= 100]
        if anomale:
            voci.append(self._voce("giacenze", "g", "%d giacenze anomale (negative o da 100 in su)" % len(anomale), motivo=self._elenco(anomale)))
        ultimo: Dict[str, datetime] = {}
        for m in movimenti:
            k = nbc(m.get("Barcode"))
            try:
                d = datetime.strptime(data_it(m.get("Data", "")), "%d/%m/%Y")
            except Exception:
                continue
            if k and (k not in ultimo or d > ultimo[k]):
                ultimo[k] = d
        limite = self.oggi().replace(tzinfo=None) - timedelta(days=FERMI_GIORNI)
        fermi = []
        for e in inv.stock():
            d = ultimo.get(nbc(e["barcode"]))
            if d and d < limite and e["qta"] > 0:
                fermi.append("%s (da %d mesi)" % (e["nome"] or e["barcode"], max(1, (self.oggi().replace(tzinfo=None) - d).days // 30)))
        if fermi:
            voci.append(self._voce("fermi", "f", "%d prodotti fermi da oltre un anno" % len(fermi),
                                   motivo="Ancora in giacenza ma senza movimenti: scaduti o già finiti? " + self._elenco(fermi)))
        return voci

    def esegui(self) -> dict:
        if not self._lock.acquire(blocking=False):
            return {"errore": "gia in corso"}
        try:
            voci = self.analizza()
            azioni = sum(1 for v in voci if v.get("azione"))
            riep = "%d voci: %d con correzione proposta, %d solo da leggere" % (len(voci), azioni, len(voci) - azioni)
            ign = set(self._leggi().get("ignorate", []))
            voci = [v for v in voci if v["id"] not in ign]   # cio che hai gia ignorato non si ripropone
            azioni = sum(1 for v in voci if v.get("azione"))
            riep = "%d voci: %d con correzione proposta, %d solo da leggere" % (len(voci), azioni, len(voci) - azioni)
            self._salva({"ultima": self.oggi().strftime("%Y-%m-%d"), "voci": voci, "riepilogo": riep, "ignorate": sorted(ign)})
            return {"ok": True, "voci": len(voci), "riepilogo": riep}
        finally:
            self._lock.release()

    def aggiungi_proposte(self, proposte: List[dict]) -> dict:
        """Mette in «Da fare» correzioni proposte da fuori (per esempio dopo un controllo a mano). Non scrive sul foglio: si applica solo ciò che approvi.
        Si accettano solo le azioni note, con i campi giusti; la stessa proposta non si ripete."""
        with self._lock:
            d = self._leggi()
            voci = d.setdefault("voci", [])
            visti = {v.get("id") for v in voci} | set(d.get("ignorate", []))
            prodotti = self.inv._dicts(SH_PROD, True)
            nuove = scartate = 0
            for pr in (proposte or [])[:100]:
                a = pr.get("azione") if isinstance(pr, dict) else None
                campi = AZIONI_PROPOSTE.get((a or {}).get("t")) if isinstance(a, dict) else None
                if not campi or not all(str(a.get(c, "") or "").strip() for c in campi) or not str(pr.get("titolo", "") or "").strip():
                    scartate += 1
                    continue
                a = {"t": a["t"], **{c: str(a[c]).strip()[:120] for c in campi}}
                if a["t"] in ("tipo", "categoria"):
                    a["bc"] = nbc(a["bc"])
                    if not a["bc"]:
                        scartate += 1
                        continue
                v = self._voce("manuale", json.dumps(a, sort_keys=True, ensure_ascii=False), str(pr["titolo"]).strip()[:120], dopo=str(pr.get("dopo", "") or "")[:120],
                               motivo=str(pr.get("motivo", "") or "")[:300], prima=str(pr.get("prima", "") or "")[:120], azione=a,
                               etichetta={"tipo": "Cambia il tipo", "unisci": "Unisci", "categoria": "Sposta"}[a["t"]],
                               prodotti=[p for p in prodotti if nbc(p.get("Barcode")) == a.get("bc")] if a.get("bc") else [])
                if v["id"] in visti:
                    continue
                visti.add(v["id"])
                voci.append(v)
                nuove += 1
            self._salva(d)
            return {"ok": True, "nuove": nuove, "scartate": scartate}

    # --- decisioni -----------------------------------------------------------
    def decidi(self, id_: str, azione: str, campi: Optional[dict] = None) -> dict:
        d = self._leggi()
        v = next((x for x in d.get("voci", []) if x.get("id") == id_), None)
        if v is None:
            return {"errore": "Voce non trovata", "stato": 404}
        if v.get("stato") != "APERTA":
            return {"errore": "Voce già chiusa", "stato": 409}
        azione = str(azione).upper()
        if azione == "APPROVA" and v.get("azione"):
            a = v["azione"]
            t = a.get("t")
            if t == "tipo":
                self.inv.imposta_tipo(a["bc"], a["tipo"])
            elif t == "categoria":
                self.inv.imposta_categoria(a["bc"], a["categoria"], a["sotto"])
            elif t == "emoji":
                self.inv.rinomina_voce_categoria(a["cat"], a["sub"], a["nuovo"])
            elif t == "unisci":
                self.inv.unisci_tipo(a["da"], a["a"])
            elif t == "unisci_prodotti":
                self.inv.unisci_prodotti(a["da"], a["a"])
            elif t == "rifiuta_tipo":
                self.inv.rifiuta_tipo(a["tipo"])
            elif t == "arricchisci" and self.arricchisci:
                self.arricchisci()
            v["stato"] = "FATTA"
        else:
            v["stato"] = "IGNORATA"
            if (v.get("azione") or {}).get("t") in ("categoria", "tipo", "unisci", "unisci_prodotti", "rifiuta_tipo", "emoji"):   # le voci riassuntive tornano ogni volta
                d["ignorate"] = sorted(set(d.get("ignorate", [])) | {v["id"]})
        self._salva(d)
        return {"ok": True, "stato": v["stato"]}
