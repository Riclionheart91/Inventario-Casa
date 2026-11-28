"""Protezioni di ingresso senza dipendenze da FastAPI (cosi si provano da sole): tetto alle foto caricate e controllo del token delle risposte a voce."""
import hmac

from .service import ApiError

MAX_FOTO = 8 * 1024 * 1024
MIN_TOKEN = 8


async def leggi_foto(f, massimo: int = MAX_FOTO) -> bytes:
    dati = await f.read(massimo + 1)
    if len(dati) > massimo:
        raise ApiError(413, "Foto troppo grande (massimo 8 MB)")
    return dati


def controlla_token_voce(acc, token_atteso: str, t: str, x_token, scope) -> None:
    """Il token puo arrivare dall'intestazione X-Token (meglio: non finisce nei log) o dall'indirizzo (?t=). Pochi errori e l'indirizzo si ferma."""
    if not token_atteso or len(token_atteso) < MIN_TOKEN:
        raise ApiError(403, "Risposte a voce spente: imposta voce_token (almeno 8 caratteri) nelle opzioni dell'app.")
    chi = "voce|" + acc.ip_reale(scope)
    if acc.bloccato(chi):
        raise ApiError(429, "Troppi tentativi: riprova tra qualche minuto.")
    dato = x_token or t
    if not dato or not hmac.compare_digest(str(dato).encode("utf-8"), token_atteso.encode("utf-8")):
        acc.registra_errore(chi)
        raise ApiError(401, "Token errato")
    acc._errori.pop(chi, None)
