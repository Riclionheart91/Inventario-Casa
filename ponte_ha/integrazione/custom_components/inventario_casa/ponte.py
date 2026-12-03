"""Logica del ponte: inoltra una richiesta dell'interfaccia esterna verso l'app Inventario Casa, nella rete interna di Home Assistant.

Nessuna dipendenza da Home Assistant: si puo provare da sola. Mai token, corpi o cookie nei log.
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import os
import re
import threading
from typing import Any, Dict, Optional, Tuple

import aiohttp

HOST_PREDEFINITO = "ddecf2a3-inventario-casa"   # slug dell'app con i trattini al posto dei trattini bassi, col prefisso del repository
PORTA = 8099
METODI = ("GET", "POST", "PUT", "DELETE")
LIMITE = 3 * 1024 * 1024                          # tetto su corpo e risposta
TIMEOUT = 110                                     # secondi
FILE_TOKEN = os.environ.get("PONTE_TOKEN_FILE", "/share/inventario_casa/ponte_token")
INTESTAZIONE_TOKEN = "X-Ponte-Token"
_HOST_OK = re.compile(r"^[A-Za-z0-9]([A-Za-z0-9.\-]{0,251}[A-Za-z0-9])?$")


class ErrorePonte(Exception):
    """Errore del ponte (non dell'app): codice breve e messaggio chiaro in italiano."""

    def __init__(self, codice: str, messaggio: str):
        super().__init__(messaggio)
        self.codice, self.messaggio = codice, messaggio


def host_valido(host: str) -> bool:
    return bool(host) and bool(_HOST_OK.match(host))


def percorso_valido(p: Any) -> bool:
    """Solo percorsi relativi che cominciano con «api/»: niente «..», «//», schema, backslash, spazi o caratteri di controllo."""
    if not isinstance(p, str) or not p.startswith("api/") or len(p) > 2000:
        return False
    if ".." in p or "//" in p or "://" in p or "\\" in p or "@" in p:
        return False
    if any(ord(c) <= 0x20 or ord(c) == 0x7F for c in p):
        return False
    bassi = p.lower()
    return not any(x in bassi for x in ("%2e", "%2f", "%5c", "%00"))


_cache: Dict[str, Any] = {"chiave": None, "token": ""}
_lock = threading.Lock()


def leggi_token(percorso: Optional[str] = None) -> str:
    """Legge il token dal file condiviso; cache con controllo della data di modifica. Vuoto se il file manca."""
    percorso = percorso or FILE_TOKEN
    try:
        st = os.stat(percorso)
        chiave = (percorso, st.st_mtime_ns, st.st_size)
        with _lock:
            if _cache["chiave"] == chiave:
                return _cache["token"]
        with open(percorso, "r", encoding="utf-8") as f:
            t = f.read().strip()
        with _lock:
            _cache["chiave"], _cache["token"] = chiave, t
        return t
    except (OSError, UnicodeDecodeError):
        with _lock:
            _cache["chiave"], _cache["token"] = None, ""
        return ""


def prepara(msg: Dict[str, Any], token: str) -> Tuple[str, str, Optional[bytes], Dict[str, str]]:
    """Controlla la richiesta del comando websocket e prepara (metodo, percorso, corpo, intestazioni). Solleva ErrorePonte."""
    metodo = str(msg.get("metodo") or "").upper()
    if metodo not in METODI:
        raise ErrorePonte("metodo_non_ammesso", "Metodo non ammesso: il ponte accetta solo GET, POST, PUT e DELETE.")
    percorso = msg.get("percorso")
    if not percorso_valido(percorso):
        raise ErrorePonte("percorso_non_ammesso", "Percorso non ammesso: il ponte inoltra solo indirizzi dell'app che cominciano con «api/».")
    if not token:
        raise ErrorePonte("ponte_non_attivo", "Il ponte non è ancora attivo: avvia l'app «Ponte Home Assistant».")
    corpo = None
    b64 = msg.get("corpo")
    if b64 not in (None, ""):
        if not isinstance(b64, str):
            raise ErrorePonte("corpo_non_valido", "Il corpo della richiesta non è valido: atteso testo in base64.")
        if len(b64) > (LIMITE * 4) // 3 + 8:
            raise ErrorePonte("corpo_troppo_grande", "La richiesta è troppo grande: il ponte accetta al massimo 3 MB.")
        try:
            corpo = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError):
            raise ErrorePonte("corpo_non_valido", "Il corpo della richiesta non è valido: base64 errato.")
        if len(corpo) > LIMITE:
            raise ErrorePonte("corpo_troppo_grande", "La richiesta è troppo grande: il ponte accetta al massimo 3 MB.")
    # SOLO Content-Type e il token segreto: nessun cookie, nessuna altra intestazione.
    h = {INTESTAZIONE_TOKEN: token}
    tipo = msg.get("tipo")
    if isinstance(tipo, str) and tipo.strip() and not any(c in tipo for c in "\r\n"):
        h["Content-Type"] = tipo.strip()[:200]
    return metodo, percorso, corpo, h


async def inoltra(sessione: "aiohttp.ClientSession", host: str, msg: Dict[str, Any], token: str) -> Dict[str, Any]:
    """Inoltra la richiesta all'app e restituisce {"stato", "tipo", "corpo"(base64)}. Solleva ErrorePonte."""
    metodo, percorso, corpo, h = prepara(msg, token)
    url = "http://%s:%d/%s" % (host, PORTA, percorso)
    try:
        async with sessione.request(metodo, url, data=corpo, headers=h, allow_redirects=False,
                                    timeout=aiohttp.ClientTimeout(total=TIMEOUT)) as r:
            if r.content_length is not None and r.content_length > LIMITE:
                raise ErrorePonte("risposta_troppo_grande", "La risposta dell'app è troppo grande: il ponte accetta al massimo 3 MB.")
            dati = bytearray()
            async for pezzo in r.content.iter_chunked(65536):
                dati += pezzo
                if len(dati) > LIMITE:
                    raise ErrorePonte("risposta_troppo_grande", "La risposta dell'app è troppo grande: il ponte accetta al massimo 3 MB.")
            return {"stato": int(r.status), "tipo": r.headers.get("Content-Type", ""), "corpo": base64.b64encode(bytes(dati)).decode("ascii")}
    except ErrorePonte:
        raise
    except asyncio.TimeoutError:
        raise ErrorePonte("timeout", "L'app Inventario Casa non ha risposto entro 110 secondi.")
    except aiohttp.ClientError:
        raise ErrorePonte("non_raggiungibile", "L'app Inventario Casa non è raggiungibile: controlla che sia avviata (e il nome host nell'integrazione).")
