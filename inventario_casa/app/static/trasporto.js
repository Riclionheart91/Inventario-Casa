/* Trasporto per la versione esterna (GitHub Pages) di Inventario Casa.
 *
 * Su Pages vive SOLO il codice dell'interfaccia: i dati restano su Home Assistant. Questo file fa da "rete" dell'app:
 * imposta window.INV_RETE (stessa firma di fetch: (url, opzioni) -> Promise<Response>) e fa passare ogni chiamata
 * './api/...' dal websocket di Home Assistant, con il comando {"type": "inventario/api", ...} realizzato dall'integrazione
 * «Inventario Casa» (il "ponte"). Nessuna dipendenza, nessun invio di dati a siti diversi dall'indirizzo di HA scelto.
 *
 * Scelte:
 *  - Accesso: login OAuth di Home Assistant (/auth/authorize + /auth/token), come l'app Lio (lio_ha.js). La verifica in due
 *    passaggi di HA vale quindi anche qui. Indirizzo e gettoni stanno solo nel localStorage dell'origine Pages
 *    (chiavi inv_ha_url, inv_ha_tok, inv_ha_state) e non vengono mai scritti nei log.
 *  - Il token di accesso si rinnova da solo col refresh token; se HA lo revoca si torna al login.
 *  - Websocket: aperto alla prima richiesta, riaperto se cade (anche dopo che il telefono lo ha sospeso). Le risposte si
 *    correlano per id; ogni richiesta ha un timeout di 110 s. Un comando che e' gia' partito NON viene rimandato (sarebbe un
 *    doppione), tranne le GET, che sono innocue. Ping ogni 30 s per accorgersi di un collegamento morto.
 *  - Corpi e risposte viaggiano in base64 (anche binari: immagini, CSV). Ogni messaggio resta sotto ~3 MB: se un corpo e'
 *    troppo grande si risponde 413 "Foto troppo grande per l'accesso esterno" (l'app ridimensiona gia' le foto a 1280 px).
 *  - Errori del ponte (success false) e di rete diventano una Response 401/502/504 con JSON {"errore": "<testo italiano>"}:
 *    app.js legge j.errore (errTesto). I problemi gravi (accesso scaduto, HA irraggiungibile, ponte non installato) sono
 *    notificati anche a chi ascolta INV_TRASPORTO.sulStato: li mostra la pagina di avvio (pages/avvio.js).
 *  - Immagini: i prodotti hanno quasi sempre URL esterni (nessun intervento), ma le foto fatte dall'utente passano dal backend
 *    (<img src="./api/off/foto/<codice>">). Il browser non puo' mandare il token nelle richieste <img>, quindi qui si
 *    intercetta l'assegnazione di img.src (e, per i nodi creati da HTML, un MutationObserver): gli indirizzi 'api/...' vengono
 *    scaricati dal ponte e mostrati come blob URL (cache di 80 voci, le piu' vecchie vengono rilasciate). app.js non cambia.
 *  - Se non c'e' ancora un accesso, le richieste restano in attesa (la pagina sta per andare al login di HA o mostra la
 *    schermata di avvio): niente raffica di errori dietro la schermata.
 *  - Per uscire / cambiare indirizzo: aprire la pagina con ?esci=1.
 */
(function (root) {
  'use strict';

  var LIM_MSG = 3000000;            // byte massimi di un messaggio websocket (JSON compreso)
  var TIMEOUT = 110000;             // ms per una richiesta
  var K_URL = 'inv_ha_url', K_TOK = 'inv_ha_tok', K_STATE = 'inv_ha_state';
  var MSG_PONTE = 'Il ponte con Home Assistant non risponde: installa l\'integrazione «Inventario Casa» (vedi guida).';
  var MSG_SCADUTO = 'L\'accesso a Home Assistant è scaduto: accedi di nuovo.';
  var MSG_RETE = 'Home Assistant non è raggiungibile: controlla l\'indirizzo e la connessione.';

  /* ---------- utilità ---------- */
  function inBase64(buf) {
    var u = new Uint8Array(buf), s = '', i, N = 0x8000;
    for (i = 0; i < u.length; i += N) s += String.fromCharCode.apply(null, u.subarray(i, i + N));
    return root.btoa(s);
  }
  function daBase64(b) {
    b = String(b == null ? '' : b).replace(/[^A-Za-z0-9+/_-]/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';   // tollera i '=' mancanti
    var s = root.atob(b), u = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function casuale() {
    try { var a = new Uint32Array(4); root.crypto.getRandomValues(a); return Array.prototype.join.call(a, '-'); } catch (e) { return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
  }
  function risposta(stato, obj) {
    return new root.Response(JSON.stringify(obj), { status: stato, headers: { 'Content-Type': 'application/json' } });
  }
  function errore(stato, testo) { return risposta(stato, { errore: testo }); }

  /* Indirizzo di Home Assistant: solo https (da una pagina https un ws:// sarebbe bloccato), tranne localhost per le prove. */
  function normalizzaIndirizzo(s) {
    s = String(s || '').trim();
    if (!s) return { ok: false, errore: 'Scrivi l\'indirizzo di Home Assistant.' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    var u;
    try { u = new root.URL(s); } catch (e) { return { ok: false, errore: 'Indirizzo non valido: scrivilo come https://casa.esempio.it' }; }
    var locale = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && locale)) {
      return { ok: false, errore: 'Serve un indirizzo https (per esempio https://casa.esempio.it): da questa pagina un indirizzo http verrebbe bloccato dal browser.' };
    }
    return { ok: true, url: u.origin };
  }
  function indirizzoWs(origine) { return origine.replace(/^http/, 'ws') + '/api/websocket'; }

  /* ---------- accesso OAuth (come creaAuth in lio_ha.js) ---------- */
  function creaAuth(o) {
    var storage = o.storage, fetchFn = o.fetchFn, adesso = o.adesso || function () { return Date.now(); };
    var origine = typeof o.origine === 'function' ? o.origine : function () { return o.origine; };
    // client_id = cartella della pagina: HA accetta il ritorno al login solo sullo stesso sito del client
    var clientId = o.pagina.replace(/[^/]*$/, '');
    var leggi = function () { try { return JSON.parse(storage.getItem(K_TOK) || 'null'); } catch (e) { return null; } };
    var salva = function (t) { try { if (t) storage.setItem(K_TOK, JSON.stringify(t)); else storage.removeItem(K_TOK); } catch (e) { /* niente */ } };

    function chiediToken(corpo) {
      return fetchFn(origine() + '/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new root.URLSearchParams(Object.assign({ client_id: clientId }, corpo)).toString()
      }).then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) {
          if (!r.ok || !d || !d.access_token) { var e = new Error('Accesso non riuscito.'); e.stato = r.status; throw e; }
          return d;
        });
      }, function () { var e = new Error(MSG_RETE); e.rete = true; throw e; });
    }
    return {
      haToken: function () { var t = leggi(); return !!(t && t.refresh); },
      completaAccesso: function (search) {
        var q = new root.URLSearchParams(search || ''), code = q.get('code');
        if (!code) return Promise.resolve(false);
        var atteso = null; try { atteso = storage.getItem(K_STATE); } catch (e) { /* niente */ }
        if (!atteso || q.get('state') !== atteso) return Promise.reject(new Error('Accesso non valido: riprova.'));
        try { storage.removeItem(K_STATE); } catch (e2) { /* niente */ }
        return chiediToken({ grant_type: 'authorization_code', code: code }).then(function (d) {
          salva({ access: d.access_token, refresh: d.refresh_token, scade: adesso() + (d.expires_in || 1800) * 1000 });
          return true;
        });
      },
      iniziaAccesso: function () {
        var state = casuale();
        try { storage.setItem(K_STATE, state); } catch (e) { /* niente */ }
        o.vai(origine() + '/auth/authorize?' + new root.URLSearchParams({
          response_type: 'code', client_id: clientId, redirect_uri: o.pagina, state: state }).toString());
      },
      /* Gettone valido: quello salvato finche' dura, altrimenti rinnovato col refresh token. */
      ottieniToken: function (forza) {
        var t = leggi();
        if (!t || !t.refresh) { var e0 = new Error('Serve l\'accesso.'); e0.serveAccesso = true; return Promise.reject(e0); }
        if (!forza && t.access && t.scade > adesso() + 60000) return Promise.resolve(t.access);
        return chiediToken({ grant_type: 'refresh_token', refresh_token: t.refresh }).then(function (d) {
          salva({ access: d.access_token, refresh: t.refresh, scade: adesso() + (d.expires_in || 1800) * 1000 });
          return d.access_token;
        }, function (e) {
          if (e.stato === 400) { salva(null); e.accessoScaduto = true; }   // revocato davvero (invalid_grant): si rifa' il login. Altri errori (rete, proxy 401/403, 5xx) non cancellano l'accesso
          throw e;
        });
      },
      esci: function () { salva(null); }
    };
  }

  /* ---------- websocket + fetch compatibile ---------- */
  function creaTrasporto(o) {
    var WS = o.WS, base = o.base, adesso = o.adesso || function () { return Date.now(); };
    var st = o.setTimeout || function (f, ms) { return root.setTimeout(f, ms); };
    var ct = o.clearTimeout || function (t) { return root.clearTimeout(t); };
    var si = o.setInterval || function (f, ms) { return root.setInterval(f, ms); };
    var ci = o.clearInterval || function (t) { return root.clearInterval(t); };
    var timeout = o.timeout || TIMEOUT;
    var notifica = o.notifica || function () {};
    var conn = null, pronto = null;

    function fine(c) {
      if (conn === c) { conn = null; pronto = null; }
      if (c.ping) { ci(c.ping); c.ping = null; }
      c.attese.forEach(function (a) { var e = new Error('Collegamento interrotto.'); e.perso = true; a.ko(e); });
      c.attese.clear();
    }
    function chiudi(s) { try { s.close(); } catch (e) { /* ok */ } }

    function apri(token) {
      return new Promise(function (ok, ko) {
        var s = new WS(o.wsUrl), c = { s: s, seq: 0, attese: new Map(), aperto: false, ultimo: adesso(), ping: null };
        var tConn = st(function () { if (!c.aperto) { ko(Object.assign(new Error(MSG_RETE), { rete: true })); chiudi(s); } }, 20000);
        s.onmessage = function (m) {
          var d; try { d = JSON.parse(m.data); } catch (e) { return; }
          c.ultimo = adesso();
          if (d.type === 'auth_required') s.send(JSON.stringify({ type: 'auth', access_token: token }));
          else if (d.type === 'auth_invalid') { ko(Object.assign(new Error('Accesso rifiutato.'), { auth: true })); chiudi(s); }
          else if (d.type === 'auth_ok') {
            c.aperto = true; conn = c; ct(tConn);
            c.ping = si(function () {
              if (adesso() - c.ultimo > 75000) { chiudi(s); fine(c); return; }
              try { s.send(JSON.stringify({ id: ++c.seq, type: 'ping' })); } catch (e) { /* la chiusura segue */ }
            }, 30000);
            ok(c);
          } else if (d.type === 'result') {
            var a = c.attese.get(d.id);
            if (!a) return;
            c.attese.delete(d.id); ct(a.t);
            a.ok(d);
          }
        };
        s.onclose = function () { ct(tConn); fine(c); if (!c.aperto) ko(Object.assign(new Error(MSG_RETE), { rete: true })); };
        s.onerror = function () { /* la chiusura segue */ };
      });
    }

    function connetti() {
      if (pronto) return pronto;
      pronto = (async function () {
        var forza = false;
        for (var t = 0; t < 2; t++) {
          var token = await o.ottieniToken(forza);
          try { return await apri(token); } catch (e) {
            if (!e.auth || t) throw e;
            forza = true;   // gettone rifiutato: ne chiedo uno nuovo e riprovo una volta
          }
        }
        throw new Error(MSG_RETE);
      })();
      pronto.catch(function () { pronto = null; });
      return pronto;
    }

    function invia(c, msg) {
      return new Promise(function (ok, ko) {
        var id = ++c.seq, a = { ok: ok, ko: ko, t: null };
        a.t = st(function () {
          c.attese.delete(id);
          ko(Object.assign(new Error('Tempo scaduto.'), { timeout: true }));
        }, timeout);
        c.attese.set(id, a);
        try { c.s.send(JSON.stringify(Object.assign({ id: id }, msg))); }
        catch (e) { c.attese.delete(id); ct(a.t); e.nonPartito = true; ko(e); }
      });
    }

    /* Un comando gia' partito non si rimanda (sarebbe un doppione), tranne le GET (ripetibile). */
    async function chiama(msg, ripetibile) {
      for (var t = 0; ; t++) {
        var c = await connetti();
        try { return await invia(c, msg); } catch (e) {
          if (t || !(e.nonPartito || (ripetibile && e.perso))) throw e;
          pronto = null; if (conn === c) conn = null; chiudi(c.s);
        }
      }
    }

    function percorso(url) {
      var b = new root.URL(base);
      var u = new root.URL(url, b);
      var cart = b.pathname.replace(/[^/]*$/, '');
      if (u.origin !== b.origin || u.pathname.indexOf(cart) !== 0) return null;
      var p = u.pathname.slice(cart.length) + u.search;
      return /^api\//.test(p) ? p : null;
    }

    function daErrorePonte(er) {
      var cod = (er && er.code) || '', msg = (er && er.message) || '';
      if (cod === 'unknown_command' || /unknown command/i.test(msg)) { notifica('ponte', MSG_PONTE); return errore(502, MSG_PONTE); }
      if (cod === 'unauthorized' || cod === 'forbidden') { notifica('scaduto', MSG_SCADUTO); return errore(401, MSG_SCADUTO); }
      if (cod === 'timeout') return errore(504, 'Home Assistant non ha risposto in tempo. Riprova.');
      return errore(502, 'Il ponte con Home Assistant ha segnalato un errore' + (msg ? ': ' + msg : '.'));
    }

    async function rete(url, opt) {
      opt = opt || {};
      if (url && typeof url === 'object') url = url.href || url.url || String(url);
      if (opt.signal && opt.signal.aborted) { var ab = new Error('Richiesta annullata.'); ab.name = 'AbortError'; throw ab; }
      var perc = null;
      try { perc = percorso(String(url)); } catch (e0) { perc = null; }
      if (!perc) return errore(400, 'Indirizzo non consentito dall\'accesso esterno.');
      var metodo = String(opt.method || 'GET').toUpperCase(), corpo = null, tipo = '';
      try {
        if (opt.body != null) {
          var r = new root.Response(opt.body), h = new root.Headers(opt.headers || {});
          var buf = await r.arrayBuffer();
          tipo = h.get('content-type') || r.headers.get('content-type') || '';
          corpo = inBase64(buf);
        }
      } catch (e1) { return errore(400, 'Non riesco a preparare i dati da inviare.'); }
      var msg = { type: 'inventario/api', metodo: metodo, percorso: perc, tipo: tipo, corpo: corpo };
      var dim = JSON.stringify(msg).length + 32;
      if (dim > LIM_MSG) return errore(413, 'Foto troppo grande per l\'accesso esterno: riprova con una foto più piccola.');
      if (o.attesa) await o.attesa();   // niente richieste finche' non c'e' un accesso

      var d;
      try { d = await chiama(msg, metodo === 'GET'); } catch (e) {
        if (e.timeout) return errore(504, 'Home Assistant non ha risposto in tempo (110 secondi). Riprova.');
        if (e.perso) return errore(502, 'Il collegamento con Home Assistant si è interrotto. Riprova.');
        if (e.accessoScaduto || e.auth) { notifica('scaduto', MSG_SCADUTO); return errore(401, MSG_SCADUTO); }
        if (e.serveAccesso) { notifica('login', 'Serve l\'accesso a Home Assistant.'); return errore(401, 'Serve l\'accesso a Home Assistant.'); }
        notifica('irraggiungibile', MSG_RETE);
        return errore(502, MSG_RETE);
      }
      if (!d.success) return daErrorePonte(d.error);
      var res = d.result || {}, stato = parseInt(res.stato, 10);
      if (!(stato >= 200 && stato <= 599)) stato = 502;
      notifica('ok', '');
      var senzaCorpo = stato === 204 || stato === 205 || stato === 304;
      var bytes = null;
      try { bytes = (!senzaCorpo && res.corpo) ? daBase64(res.corpo) : null; } catch (e2) { return errore(502, 'Risposta del ponte non leggibile.'); }
      var hd = {};
      if (bytes && bytes.length) hd['Content-Type'] = res.tipo || 'application/octet-stream';
      return new root.Response(senzaCorpo ? null : (bytes || new Uint8Array(0)), { status: stato, headers: hd });
    }

    /* Dopo che il telefono ha sospeso la pagina il collegamento puo' essere morto: lo verifico con un ping. */
    function verifica() {
      var c = conn;
      if (!c) return;
      var prima = c.ultimo;
      try { c.s.send(JSON.stringify({ id: ++c.seq, type: 'ping' })); } catch (e) { chiudi(c.s); fine(c); return; }
      st(function () { if (conn === c && c.ultimo === prima) { chiudi(c.s); fine(c); } }, 5000);
    }
    function chiudiTutto() { var c = conn; if (c) { chiudi(c.s); fine(c); } pronto = null; }

    return { rete: rete, chiama: chiama, verifica: verifica, chiudi: chiudiTutto, inBase64: inBase64, daBase64: daBase64 };
  }

  /* ---------- immagini che passano dal backend (api/...) ---------- */
  function installaImmagini(rt, rete) {
    var Img = rt.HTMLImageElement;
    if (!Img || !Img.prototype) return false;
    var d = Object.getOwnPropertyDescriptor(Img.prototype, 'src');
    if (!d || !d.set || !d.get) return false;
    var rx = /^(?:\.\/)?api\//, cache = new Map(), ordine = [];
    function carica(img, rel) {
      var p = cache.get(rel);
      if (!p) {
        p = rete('./' + rel.replace(/^\.\//, ''), { method: 'GET' }).then(function (r) {
          if (!r.ok) throw new Error('immagine non disponibile');
          return r.blob();
        }).then(function (b) { return rt.URL.createObjectURL(b); });
        cache.set(rel, p); ordine.push(rel);
        while (ordine.length > 80) {
          var v = ordine.shift(), q = cache.get(v); cache.delete(v);
          if (q) q.then(function (u) { try { rt.URL.revokeObjectURL(u); } catch (e) { /* ok */ } }, function () {});
        }
      }
      p.then(function (u) {
        if (img.__invRel !== rel) return;   // nel frattempo l'immagine e' cambiata
        d.set.call(img, u);
      }, function () {
        cache.delete(rel);
        if (img.__invRel === rel) { try { img.dispatchEvent(new rt.Event('error')); } catch (e) { /* ok */ } }
      });
    }
    Object.defineProperty(Img.prototype, 'src', {
      configurable: true, enumerable: d.enumerable,
      get: function () { return d.get.call(this); },
      set: function (v) {
        var s = String(v);
        if (rx.test(s)) { this.__invRel = s; try { this.removeAttribute('src'); } catch (e) { /* ok */ } carica(this, s); }
        else { this.__invRel = null; d.set.call(this, v); }
      }
    });
    if (rt.MutationObserver && rt.document && rt.document.documentElement) {
      var ctrl = function (img) {
        var a = img.getAttribute && img.getAttribute('src');
        if (a && rx.test(a) && img.__invRel !== a) img.src = a;
      };
      new rt.MutationObserver(function (lista) {
        lista.forEach(function (m) {
          if (m.type === 'attributes') { if (m.target.tagName === 'IMG') ctrl(m.target); return; }
          Array.prototype.forEach.call(m.addedNodes || [], function (n) {
            if (n.nodeType !== 1) return;
            if (n.tagName === 'IMG') ctrl(n);
            else if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('img'), ctrl);
          });
        });
      }).observe(rt.document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    }
    return true;
  }

  /* ---------- avvio nel browser ---------- */
  var API = { creaAuth: creaAuth, creaTrasporto: creaTrasporto, normalizzaIndirizzo: normalizzaIndirizzo, inBase64: inBase64, daBase64: daBase64, installaImmagini: installaImmagini };
  root.INV_TRASPORTO = API;
  if (!(root.localStorage && root.location && root.WebSocket && root.Response)) return;

  var ls = root.localStorage;
  /* iOS puo svuotare il localStorage (poco spazio, lunga inattivita): gettone e indirizzo vengono copiati anche in IndexedDB e,
     se nel localStorage mancano, ripristinati all'avvio. Si chiede inoltre al browser di non cancellare i dati dell'app. */
  try { if (root.navigator && root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist(); } catch (e) { /* ok */ }
  function idb(op, k, v) {
    return new Promise(function (ok) {
      try {
        if (!root.indexedDB) return ok(null);
        var r = root.indexedDB.open('invAutorizzazioni', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('k'); };
        r.onerror = function () { ok(null); };
        r.onsuccess = function () {
          try {
            var tx = r.result.transaction('k', op === 'get' ? 'readonly' : 'readwrite'), os = tx.objectStore('k');
            var q = op === 'get' ? os.get(k) : op === 'set' ? os.put(v, k) : os.delete(k);
            tx.oncomplete = function () { ok(op === 'get' ? q.result : true); r.result.close(); };
            tx.onerror = function () { ok(null); };
          } catch (e) { ok(null); }
        };
      } catch (e) { ok(null); }
    });
  }
  var storage = {
    getItem: function (k) { return ls.getItem(k); },
    setItem: function (k, v) { ls.setItem(k, v); if (k === K_TOK || k === K_URL) idb('set', k, v); },
    removeItem: function (k) { ls.removeItem(k); if (k === K_TOK || k === K_URL) idb('del', k); }
  };
  var ripristino = Promise.all([idb('get', K_TOK), idb('get', K_URL)]).then(function (r) {
    try {
      if (r[0] && !ls.getItem(K_TOK)) ls.setItem(K_TOK, r[0]);
      if (r[1] && !ls.getItem(K_URL)) ls.setItem(K_URL, r[1]);
    } catch (e) { /* ok */ }
    // copia anche nel verso opposto: se nel localStorage c'e qualcosa che manca nella copia, la si aggiorna
    try { if (ls.getItem(K_TOK) && !r[0]) idb('set', K_TOK, ls.getItem(K_TOK)); if (ls.getItem(K_URL) && !r[1]) idb('set', K_URL, ls.getItem(K_URL)); } catch (e2) { /* ok */ }
  });
  var pagina = root.location.origin + root.location.pathname.replace(/[^/]*$/, '');   // cartella dell'app, senza ?code=...
  var indirizzo = null, stato = { fase: 'indirizzo', messaggio: '' }, ascoltatori = [], gate = null;
  var leggiUrl = function () { try { return storage.getItem(K_URL) || ''; } catch (e) { return ''; } };
  var imposta = function (fase, messaggio) {
    if (stato.fase === fase && stato.messaggio === (messaggio || '')) return;
    stato = { fase: fase, messaggio: messaggio || '' };
    ascoltatori.slice().forEach(function (f) { try { f(stato); } catch (e) { /* un ascoltatore guasto non ferma gli altri */ } });
  };
  indirizzo = '';
  var auth = creaAuth({
    origine: function () { return indirizzo; }, pagina: pagina, storage: storage,
    fetchFn: function (u, opt) { return root.fetch(u, opt); },
    vai: function (u) { root.location.assign(u); }
  });
  // l'indirizzo websocket dipende dall'indirizzo scelto (puo' cambiare): wsUrl e' un getter, letto a ogni connessione
  var T = (function () {
    return creaTrasporto({
      get wsUrl() { return indirizzoWs(indirizzo); }, WS: root.WebSocket, base: pagina,
      ottieniToken: function (f) { return auth.ottieniToken(f); },
      notifica: function (tipo, msg) {
        if (tipo === 'ok') { if (stato.fase !== 'indirizzo' && stato.fase !== 'login') imposta('ok', ''); }
        else imposta(tipo, msg);
      },
      attesa: function () {
        if (gate) return gate;
        if (!indirizzo || !auth.haToken()) return new Promise(function () { /* resta in attesa: si va al login di HA */ });
        return null;
      }
    });
  })();

  function pulisciUrl() { try { root.history.replaceState(null, '', pagina); } catch (e) { /* ok */ } }
  function avvia() {
  var n0 = normalizzaIndirizzo(leggiUrl()); indirizzo = n0.ok ? n0.url : '';
  var q = new root.URLSearchParams(root.location.search || '');
  if (q.get('esci') === '1') {
    auth.esci(); try { storage.removeItem(K_URL); } catch (e) { /* ok */ }
    indirizzo = ''; pulisciUrl();
  }
  if (!indirizzo) imposta('indirizzo', '');
  else if (q.get('code')) {
    gate = auth.completaAccesso(root.location.search).then(function () { pulisciUrl(); gate = null; imposta('ok', ''); }, function (e) {
      pulisciUrl(); gate = null;
      imposta('errore', e && e.message ? e.message : 'Accesso non riuscito.');
    });
  } else if (!auth.haToken()) imposta('login', '');
  else imposta('ok', '');
  }
  gate = ripristino.then(function () { gate = null; avvia(); return gate || ((!indirizzo || !auth.haToken()) ? new Promise(function () { /* senza accesso le richieste restano in attesa del login */ }) : null); });   // con un ritorno dal login (?code=) si aspetta anche quello


  root.INV_RETE = function (url, opt) { return T.rete(url, opt); };
  Object.assign(API, {
    stato: function () { return stato; },
    sulStato: function (f) { ascoltatori.push(f); try { f(stato); } catch (e) { /* ok */ } },
    indirizzo: function () { return indirizzo; },
    impostaIndirizzo: function (s) {
      var n = normalizzaIndirizzo(s);
      if (!n.ok) return n;
      if (n.url !== indirizzo) { auth.esci(); T.chiudi(); }
      indirizzo = n.url;
      try { storage.setItem(K_URL, indirizzo); } catch (e) { /* ok */ }
      imposta(auth.haToken() ? 'ok' : 'login', '');
      return n;
    },
    iniziaAccesso: function () { if (indirizzo) auth.iniziaAccesso(); },
    cambiaIndirizzo: function () { auth.esci(); T.chiudi(); try { storage.removeItem(K_URL); } catch (e) { /* ok */ } indirizzo = ''; imposta('indirizzo', ''); },
    riprova: function () { return T.rete('./api/config', { method: 'GET' }); }
  });
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'visible') T.verifica(); });
  }
  installaImmagini(root, root.INV_RETE);
})(typeof window !== 'undefined' ? window : globalThis);
