#!/usr/bin/env python3
"""Costruisce la versione di Inventario Casa per GitHub Pages (solo libreria standard).

Copia inventario_casa/app/static in una cartella di uscita (default: pages_dist/), aggiunge la schermata di avvio
(pages/avvio.js e avvio.css), imposta nell'index.html COPIATO gli script nell'ordine giusto (trasporto.js prima di app.js e di ogni altro script)
e riscrive manifest e service worker con percorsi relativi, adatti a stare sotto /<nome-repo>/ su github.io.
I file sorgente non vengono modificati. Uso:  python tools/build_pages.py [cartella_di_uscita]
"""
import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
STATIC = RADICE / "inventario_casa" / "app" / "static"
PAGES = RADICE / "pages"
CONFIG = RADICE / "inventario_casa" / "config.yaml"
MARCATORE = ".build_pages"          # segna una cartella di uscita creata da questo script (si puo' ripulire)
SALTA = {"sw.js", "manifest.json", "__pycache__"}
NUOVI = ["trasporto.js", "avvio.js"]  # script aggiunti, in questo ordine, PRIMA di app.js


def versione():
    t = CONFIG.read_text(encoding="utf-8")
    m = re.search(r'^version:\s*["\']?([^"\'\s#]+)', t, re.M)
    if not m:
        raise SystemExit("Versione non trovata in " + str(CONFIG))
    return m.group(1)


def prepara_html(html, ver):
    """index.html per Pages: avvio.css dopo gli altri fogli di stile, trasporto.js e avvio.js prima di app.js."""
    m = re.search(r'<script src="app\.js(\?v=[^"]*)?"></script>', html)
    if not m:
        raise SystemExit("index.html: tag <script src=\"app.js...\"> non trovato")
    q = m.group(1) or ("?v=" + ver)
    scripts = "".join('<script src="%s%s"></script>\n' % (n, q) for n in NUOVI)
    primo = html.find('<script src="')   # prima di QUALUNQUE script dell'app (anche uno che avvolge la rete, come offline.js)
    html = html[:primo] + scripts + html[primo:]
    css = '<link rel="stylesheet" href="avvio.css%s">\n' % q
    if "</head>" not in html:
        raise SystemExit("index.html: </head> non trovato")
    html = html.replace("</head>", css + "</head>", 1)
    return html, q


def service_worker(ver, file_cache):
    elenco = json.dumps(sorted(file_cache), ensure_ascii=False)
    return """// Service worker della versione su GitHub Pages (generato da tools/build_pages.py, versione %(v)s).
// Rete per prima, copia salvata se manca la connessione: il codice resta avviabile anche offline, i dati NO (stanno su Home Assistant).
// Non intercetta altro che file della stessa cartella, e mai i collegamenti verso Home Assistant.
var CACHE = 'inventario-pages-%(v)s';
var FILE = %(elenco)s;
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILE.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).catch(function () {}));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n.indexOf('inventario-pages-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.search.indexOf('code=') >= 0) return;
  e.respondWith(fetch(r).then(function (resp) {
    if (resp && resp.ok) { var copia = resp.clone(); caches.open(CACHE).then(function (c) { c.put(r, copia); }); }
    return resp;
  }).catch(function () { return caches.match(r, { ignoreSearch: false }).then(function (h) { return h || caches.match('./'); }); }));
});
""" % {"v": ver, "elenco": elenco}


def costruisci(uscita, quiet=False):
    uscita = Path(uscita).resolve()
    if uscita in (RADICE, STATIC, PAGES) or uscita in RADICE.parents or STATIC in uscita.parents or PAGES in uscita.parents:
        raise SystemExit("Cartella di uscita non valida: " + str(uscita))
    if uscita.exists():
        if any(uscita.iterdir()) and not (uscita / MARCATORE).exists():
            raise SystemExit("La cartella %s non e' vuota e non e' stata creata da questo script: scegline un'altra." % uscita)
        shutil.rmtree(uscita)
    ver = versione()
    shutil.copytree(STATIC, uscita, ignore=shutil.ignore_patterns(*SALTA, "*.pyc"))
    for nome in ("avvio.js", "avvio.css"):
        shutil.copy2(PAGES / nome, uscita / nome)
    if not (uscita / "trasporto.js").exists():
        raise SystemExit("trasporto.js manca in " + str(STATIC))

    html, q = prepara_html((STATIC / "index.html").read_text(encoding="utf-8"), ver)
    (uscita / "index.html").write_text(html, encoding="utf-8")

    man = json.loads((STATIC / "manifest.json").read_text(encoding="utf-8"))
    man.update({"start_url": "./", "scope": "./", "id": "./"})
    (uscita / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")

    (uscita / "versione.json").write_text(json.dumps({"versione": ver, "pages": True}, indent=1), encoding="utf-8")
    (uscita / ".nojekyll").write_text("", encoding="utf-8")
    (uscita / MARCATORE).write_text("", encoding="utf-8")

    cache = ["./", "index.html", "manifest.json"] + sorted(
        p.relative_to(uscita).as_posix() + (q if p.suffix in (".js", ".css") else "")
        for p in uscita.rglob("*") if p.is_file() and p.suffix in (".js", ".css", ".svg", ".png")
        and p.name not in ("sw.js",))
    (uscita / "sw.js").write_text(service_worker(ver, cache), encoding="utf-8")
    if not quiet:
        print("Pages: versione %s -> %s (%d file)" % (ver, uscita, sum(1 for p in uscita.rglob("*") if p.is_file())))
    return uscita


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("uscita", nargs="?", default=str(RADICE / "pages_dist"), help="cartella di uscita (default: pages_dist)")
    a = ap.parse_args(argv)
    costruisci(a.uscita)
    return 0


if __name__ == "__main__":
    sys.exit(main())
