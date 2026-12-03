/* Coda locale delle azioni di scrittura per l'uso senza rete.
   Logica pura, senza DOM: si prova con node (tests/test_offline_js.py). app.js la collega a api() e al banner.
   Regole:
   - si accodano solo le scritture dell'elenco PERCORSI (movimenti di carico/scarico e Controllo inventario);
   - si accoda solo un errore di RETE (TypeError di fetch, rete assente); gli errori HTTP (400, 403...) non si accodano mai;
   - la coda sta in localStorage e sopravvive alla chiusura dell'app;
   - il rinvio e in ordine; se un'azione fallisce con errore HTTP viene tolta e segnalata; se manca ancora la rete ci si ferma. */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.InvOffline = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CHIAVE = 'invCoda';
  var PERCORSI = [['POST', 'api/movimento']];   // le sole scritture che si possono fare senza rete
  var MAX_CODA = 200;

  function scrivibile(method, path) {
    var m = String(method || 'GET').toUpperCase(), p = String(path || '').replace(/^\.\//, '').split('?')[0];
    for (var i = 0; i < PERCORSI.length; i++) if (PERCORSI[i][0] === m && PERCORSI[i][1] === p) return true;
    return false;
  }
  /* errore di rete = la richiesta non e arrivata. Un errore HTTP (e.http) ha sempre risposto il server: non e rete. */
  function eRete(err, online) {
    if (err && err.http) return false;
    if (online === false) return true;
    if (err && err.rete === true) return true;
    return typeof TypeError !== 'undefined' && err instanceof TypeError;
  }
  function chiaveRiga(b) {
    var bc = String(b.barcode || ''); if (bc === 'undefined' || bc === 'null') bc = '';
    return [bc || String(b.prodotto || ''), b.location || 'Casa', b.categoria || ''].join('|');
  }
  function deltaDi(item) {   // +q per un Carico, -q per uno Scarico; 0 per il resto
    var b = item.body || {}, q = Number(b.quantita) || 0;
    if (b.tipo === 'Carico') return q; if (b.tipo === 'Scarico') return -q; return 0;
  }
  function etichetta(body) {
    var b = body || {}, t = b.tipo === 'Carico' ? 'Carico' : b.tipo === 'Scarico' ? 'Scarico' : (b.tipo || 'Movimento');
    var n = b.quantita !== undefined ? ' ' + b.quantita : '';
    return t + n + (b.prodotto ? ' · ' + b.prodotto : (b.barcode ? ' · ' + b.barcode : '')) + (b.location ? ' (' + b.location + ')' : '');
  }

  /* opz: { storage:{getItem,setItem}, online:function()->bool|undefined, invia:function(item)->Promise, ora:function()->ms,
            cambio:function(), scartata:function(item, err), inviata:function(item) } */
  function creaCoda(opz) {
    opz = opz || {};
    var storage = opz.storage, voci = [], senzaRete = false, inCorso = null, seq = 0;
    var ora = opz.ora || function () { return Date.now(); };
    function online() { return opz.online ? opz.online() : undefined; }
    function salva() { try { if (storage) storage.setItem(CHIAVE, JSON.stringify(voci)); } catch (e) { /* spazio pieno: resta in memoria */ } }
    function carica() {
      try { var v = JSON.parse((storage && storage.getItem(CHIAVE)) || '[]'); voci = Array.isArray(v) ? v.filter(function (x) { return x && x.path && x.id; }) : []; } catch (e) { voci = []; }
    }
    function cambio() { if (opz.cambio) try { opz.cambio(); } catch (e) { /* ok */ } }
    carica();

    var c = {
      elenco: function () { return voci.slice(); },
      conta: function () { return voci.length; },
      senzaRete: function () { return senzaRete || online() === false; },
      segnalaRete: function (ok) { var prima = senzaRete; senzaRete = !ok; if (prima !== senzaRete) cambio(); },
      scrivibile: scrivibile,
      eRete: function (err) { return eRete(err, online()); },
      aggiungi: function (method, path, body) {
        if (!scrivibile(method, path)) throw new Error('Percorso non accodabile');
        if (voci.length >= MAX_CODA) throw new Error('Coda piena: aspetta che torni la rete.');
        var item = { id: ora().toString(36) + '-' + (++seq) + '-' + Math.random().toString(36).slice(2, 7), method: String(method).toUpperCase(), path: path, body: body, ts: ora(), label: etichetta(body) };
        voci.push(item); salva(); cambio(); return item;
      },
      scarta: function (id) {   // l'utente toglie un'azione dalla coda
        var n = voci.length; voci = voci.filter(function (x) { return x.id !== id || (inCorso && inCorso.id === id); });
        if (voci.length !== n) { salva(); cambio(); return true; } return false;
      },
      delta: function (chiave) { var t = 0; voci.forEach(function (x) { if (chiaveRiga(x.body || {}) === chiave) t += deltaDi(x); }); return Math.round(t * 100) / 100; },
      deltaDi: deltaDi,
      chiaveRiga: chiaveRiga,
      /* rinvio in ordine. Una sola esecuzione alla volta: chi richiama mentre gira riceve la stessa promessa (niente doppioni). */
      parti: function () {
        if (c._p) return c._p;
        c._p = (function passo(esito) {
          if (!voci.length) return Promise.resolve(esito);
          if (online() === false) { c.segnalaRete(false); esito.fermata = 'rete'; return Promise.resolve(esito); }
          var item = voci[0]; inCorso = item;
          return Promise.resolve().then(function () { return opz.invia(item); }).then(function () {
            voci = voci.filter(function (x) { return x.id !== item.id; }); salva(); inCorso = null;
            esito.inviate.push(item); c.segnalaRete(true); cambio();
            if (opz.inviata) try { opz.inviata(item); } catch (e) { /* ok */ }
            return passo(esito);
          }, function (err) {
            inCorso = null;
            if (eRete(err, online())) { c.segnalaRete(false); esito.fermata = 'rete'; cambio(); return esito; }
            voci = voci.filter(function (x) { return x.id !== item.id; }); salva();   // errore HTTP: l'azione non andra mai a buon fine, si toglie
            esito.scartate.push({ item: item, errore: err }); cambio();
            if (opz.scartata) try { opz.scartata(item, err); } catch (e) { /* ok */ }
            return passo(esito);
          });
        })({ inviate: [], scartate: [], fermata: '' }).then(function (e) { c._p = null; return e; }, function (e) { c._p = null; throw e; });
        return c._p;
      }
    };
    return c;
  }
  return { creaCoda: creaCoda, scrivibile: scrivibile, eRete: eRete, chiaveRiga: chiaveRiga, deltaDi: deltaDi, etichetta: etichetta, CHIAVE: CHIAVE, PERCORSI: PERCORSI };
});
