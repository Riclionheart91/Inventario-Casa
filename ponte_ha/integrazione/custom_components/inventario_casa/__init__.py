"""Inventario Casa: ponte tra l'interfaccia esterna (GitHub Pages) e l'app Inventario Casa.

L'interfaccia esterna si collega al websocket di Home Assistant (utente autenticato, con la sua verifica in due passaggi) e invia
il comando «inventario/api». L'integrazione inoltra la richiesta nella rete interna all'app, con un'intestazione segreta.
La porta 8099 non va esposta.

VANTAGGI: nessuna porta aperta, il login e quello di Home Assistant (OAuth + eventuale verifica in due passaggi), niente codice
di famiglia da ricordare, un solo canale (il websocket) per le richieste.
RISCHI: il comando e aperto a QUALSIASI utente autenticato di Home Assistant (non solo agli amministratori), perche l'inventario lo usa
tutta la famiglia: chi ha un account puo leggere e, se l'app non e in sola lettura, scrivere l'inventario. Il token segreto sta in
/share/inventario_casa/ponte_token (leggibile dalle app con la mappa share). Chi controlla Home Assistant controlla il ponte.
"""
from __future__ import annotations

import logging

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .ponte import ErrorePonte, HOST_PREDEFINITO, inoltra, leggi_token

DOMAIN = "inventario_casa"
CONF_HOST = "host"
_LOG = logging.getLogger(__name__)


def _host(hass: HomeAssistant) -> str:
    for e in hass.config_entries.async_entries(DOMAIN):
        return (e.data.get(CONF_HOST) or HOST_PREDEFINITO).strip() or HOST_PREDEFINITO
    return HOST_PREDEFINITO


@websocket_api.websocket_command({
    vol.Required("type"): "inventario/api",
    vol.Required("metodo"): str,
    vol.Required("percorso"): str,
    vol.Optional("tipo"): vol.Any(str, None),
    vol.Optional("corpo"): vol.Any(str, None),
})
@websocket_api.async_response
async def ws_inventario_api(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Inoltra la richiesta all'app. Richiede un utente autenticato (lo garantisce il websocket); non solo amministratori."""
    if connection.user is None:
        connection.send_error(msg["id"], "non_autorizzato", "Accesso negato: serve un utente di Home Assistant.")
        return
    try:
        token = await hass.async_add_executor_job(leggi_token)
        risultato = await inoltra(_sessione(hass), _host(hass), msg, token)
    except ErrorePonte as e:
        connection.send_error(msg["id"], e.codice, e.messaggio)
        return
    except Exception:   # mai dettagli (potrebbero contenere dati) nei log
        _LOG.error("Errore imprevisto nel ponte Inventario Casa")
        connection.send_error(msg["id"], "errore_interno", "Errore interno del ponte: controlla i log di Home Assistant.")
        return
    connection.send_result(msg["id"], risultato)


def _sessione(hass: HomeAssistant):
    from homeassistant.helpers.aiohttp_client import async_get_clientsession
    return async_get_clientsession(hass)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    dati = hass.data.setdefault(DOMAIN, {})
    if not dati.get("registrato"):      # il comando si registra UNA volta sola (resta fino al riavvio)
        websocket_api.async_register_command(hass, ws_inventario_api)
        dati["registrato"] = True
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return True
