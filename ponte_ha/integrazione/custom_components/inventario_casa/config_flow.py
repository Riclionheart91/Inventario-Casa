"""Configurazione guidata: un solo passaggio da confermare, con il nome host dell'app (facoltativo)."""
from __future__ import annotations

import voluptuous as vol
from homeassistant import config_entries

from .ponte import HOST_PREDEFINITO, host_valido

DOMAIN = "inventario_casa"
CONF_HOST = "host"


class InventarioCasaFlusso(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()   # una sola istanza
        errori = {}
        if user_input is not None:
            host = (user_input.get(CONF_HOST) or HOST_PREDEFINITO).strip()
            if host_valido(host):
                return self.async_create_entry(title="Inventario Casa", data={CONF_HOST: host})
            errori[CONF_HOST] = "host_non_valido"
        schema = vol.Schema({vol.Optional(CONF_HOST, default=HOST_PREDEFINITO): str})
        return self.async_show_form(step_id="user", data_schema=schema, errors=errori)
