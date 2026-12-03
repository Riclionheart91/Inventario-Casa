# Ponte Home Assistant

Questa app installa l'integrazione personalizzata «Inventario Casa» e crea il token segreto condiviso con l'app Inventario Casa. Poi si ferma da sola: serve solo la prima volta (e a ogni aggiornamento dell'integrazione).

## Come si usa
1. Installa e **avvia** questa app. Nei log leggi i passi successivi.
2. **Riavvia Home Assistant.**
3. Impostazioni → Dispositivi e servizi → Aggiungi integrazione → **Inventario Casa**. Conferma (il nome host predefinito è `ddecf2a3-inventario-casa`).
4. Nell'app Inventario Casa serve la versione con la mappa `share` (si aggiorna da sola con l'aggiornamento dell'app).

## Opzioni
- `ruota_token`: acceso, al prossimo avvio rigenera il token (il vecchio smette di valere subito). Un token esistente non viene mai sovrascritto altrimenti.

## Sicurezza
- Il token sta in `/share/inventario_casa/ponte_token` (permessi 600) e non viene mai scritto nei log.
- Il ponte accetta richieste solo dagli utenti autenticati di Home Assistant (anche non amministratori) e le inoltra solo all'app Inventario Casa, solo verso indirizzi `api/…`.
- La porta 8099 non va esposta: il ponte usa la rete interna.
