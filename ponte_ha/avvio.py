"""Ponte Home Assistant: installa l'integrazione «Inventario Casa» e prepara il token condiviso. Poi esce (startup: once).

Percorsi sovrascrivibili con variabili d'ambiente (per i test):
  PONTE_SORGENTE   cartella dell'integrazione (default /srv/integrazione/custom_components/inventario_casa)
  PONTE_CONFIG     cartella di configurazione di Home Assistant (default: /homeassistant se esiste, altrimenti /config)
  PONTE_TOKEN_FILE file del token (default /share/inventario_casa/ponte_token)
  RUOTA_TOKEN      "true" per rigenerare il token
Il token non viene MAI stampato.
"""
import os
import secrets
import shutil
import sys


def _config_dir() -> str:
    e = os.environ.get("PONTE_CONFIG")
    if e:
        return e
    return "/homeassistant" if os.path.isdir("/homeassistant") else "/config"


def installa(sorgente: str, config: str) -> str:
    """Copia l'integrazione in <config>/custom_components/inventario_casa, cancellando prima la vecchia copia di quella sola cartella."""
    if not os.path.isdir(sorgente):
        raise FileNotFoundError("sorgente dell'integrazione non trovata")
    if not os.path.isdir(config):
        raise FileNotFoundError("cartella di configurazione di Home Assistant non trovata (mappa homeassistant_config)")
    dest = os.path.join(config, "custom_components", "inventario_casa")
    if os.path.lexists(dest):
        if os.path.islink(dest) or os.path.isfile(dest):
            os.remove(dest)
        else:
            shutil.rmtree(dest)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    shutil.copytree(sorgente, dest, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    return dest


def prepara_token(percorso: str, ruota: bool) -> str:
    """Crea il token (48 caratteri casuali, permessi 600). Non sovrascrive un token esistente, salvo ruota. Ritorna 'creato', 'ruotato' o 'esistente'."""
    esiste = os.path.isfile(percorso) and os.path.getsize(percorso) > 0
    if esiste and not ruota:
        os.chmod(percorso, 0o600)
        return "esistente"
    os.makedirs(os.path.dirname(percorso), exist_ok=True)
    token = secrets.token_urlsafe(36)      # 36 byte = 48 caratteri
    tmp = percorso + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(token)
    os.chmod(tmp, 0o600)
    os.replace(tmp, percorso)
    return "ruotato" if esiste else "creato"


def main() -> int:
    sorgente = os.environ.get("PONTE_SORGENTE", "/srv/integrazione/custom_components/inventario_casa")
    token_file = os.environ.get("PONTE_TOKEN_FILE", "/share/inventario_casa/ponte_token")
    ruota = os.environ.get("RUOTA_TOKEN", "false").strip().lower() in ("1", "true", "yes", "si")
    try:
        dest = installa(sorgente, _config_dir())
        print("Integrazione «Inventario Casa» installata in %s" % dest, flush=True)
        esito = prepara_token(token_file, ruota)
    except Exception as e:
        print("ERRORE: %s. Controlla che l'app abbia le cartelle di Home Assistant e share." % e.__class__.__name__, flush=True)
        return 1
    print({"creato": "Token del ponte creato.", "ruotato": "Token del ponte rigenerato: riavvia anche l'app Inventario Casa solo se non lo rilegge da sola.",
           "esistente": "Token del ponte già presente: lasciato com'è (per rigenerarlo accendi «ruota_token»)."}[esito], flush=True)
    print("", flush=True)
    print("PROSSIMI PASSI:", flush=True)
    print("1. Riavvia Home Assistant.", flush=True)
    print("2. Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Inventario Casa.", flush=True)
    print("3. Nell'app Inventario Casa il ponte si attiva da solo (serve l'app aggiornata con la mappa «share»).", flush=True)
    print("Il token resta nel file condiviso e non viene mai mostrato nei log.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
