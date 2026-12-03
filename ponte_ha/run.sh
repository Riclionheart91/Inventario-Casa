#!/usr/bin/with-contenv bashio
# Le opzioni arrivano da Home Assistant. Il token non viene mai stampato nei log.
export RUOTA_TOKEN="$(bashio::config 'ruota_token')"
cd /srv
exec python3 /srv/avvio.py
