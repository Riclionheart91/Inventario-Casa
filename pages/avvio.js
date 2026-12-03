/* Schermata di avvio per la versione su GitHub Pages: chiede l'indirizzo https di Home Assistant (lo ricorda nel browser),
 * avvia il login di Home Assistant e mostra gli stati di errore. Dopo l'accesso scompare e si vede l'app.
 * Funziona insieme a trasporto.js (window.INV_TRASPORTO): qui c'e' solo l'aspetto. Nessuna rete. */
(function () {
  'use strict';
  var T = window.INV_TRASPORTO;
  if (!T || !T.sulStato) return;
  var box = document.createElement('div');
  box.id = 'inv-avvio'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'av-t');
  document.body.appendChild(box);

  function el(tag, cls, testo) { var e = document.createElement(tag); if (cls) e.className = cls; if (testo != null) e.textContent = testo; return e; }
  function bottone(testo, cls, fn) { var b = el('button', 'av-btn' + (cls ? ' ' + cls : ''), testo); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function scheda(titolo, testo, errore) {
    box.textContent = '';
    var c = el('div', 'av-card'), h = el('h1', '', titolo); h.id = 'av-t';
    c.appendChild(h);
    var tp = testo ? el('p', errore ? 'av-err' : '', testo) : null;
    if (tp) { if (errore) tp.setAttribute('role', 'alert'); c.appendChild(tp); }
    box.appendChild(c); box.hidden = false;
    return c;
  }
  function formIndirizzo(errore) {
    var c = scheda('Inventario Casa', 'Scrivi l\'indirizzo di Home Assistant che usi fuori casa. L\'app non conserva dati: restano tutti su Home Assistant.');
    var f = el('form'), l = el('label', '', 'Indirizzo di Home Assistant'), i = el('input'), err = el('p', 'av-err', errore || ''); err.id = 'av-err'; err.setAttribute('role', 'alert');
    l.setAttribute('for', 'av-url'); i.id = 'av-url'; i.type = 'text'; i.inputMode = 'url'; i.placeholder = 'https://casa.esempio.it'; i.autocomplete = 'url'; i.setAttribute('aria-describedby', 'av-err'); i.setAttribute('enterkeyhint', 'go'); i.autocapitalize = 'off'; i.spellcheck = false;
    i.value = T.indirizzo() || '';
    err.hidden = !errore; err.style.marginTop = '8px';
    var ok = el('button', 'av-btn', 'Continua'); ok.type = 'submit';
    f.appendChild(l); f.appendChild(i); f.appendChild(err); f.appendChild(ok);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var r = T.impostaIndirizzo(i.value);
      if (!r.ok) { err.textContent = r.errore; err.hidden = false; i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
      T.iniziaAccesso();
    });
    c.appendChild(f);
    c.appendChild(el('p', 'av-note', 'Serve un indirizzo https raggiungibile da Internet. Il login è quello di Home Assistant, con la verifica in due passaggi se l\'hai attivata.'));
    i.focus();
  }
  function login(titolo, testo, errore) {
    var c = scheda(titolo, testo, errore);
    c.appendChild(bottone('Accedi con Home Assistant', '', function () { T.iniziaAccesso(); }));
    c.appendChild(bottone('Cambia indirizzo', 'av-sec', function () { T.cambiaIndirizzo(); }));
    c.appendChild(el('p', 'av-note', 'Indirizzo: ' + (T.indirizzo() || '')));
  }
  function problema(titolo, testo) {
    var c = scheda(titolo, testo, true);
    c.appendChild(bottone('Riprova', '', function () { box.hidden = true; T.riprova().then(function (r) { if (r.ok) location.reload(); else mostra(T.stato()); }, function () { mostra(T.stato()); }); }));
    c.appendChild(bottone('Chiudi', 'av-sec', function () { box.hidden = true; }));
    c.appendChild(bottone('Cambia indirizzo', 'av-sec', function () { T.cambiaIndirizzo(); }));
  }

  function mostra(s) {
    switch (s.fase) {
      case 'indirizzo': formIndirizzo(''); break;
      case 'login': login('Accedi', 'Per usare l\'inventario accedi con il tuo utente di Home Assistant.'); break;
      case 'scaduto': login('Accesso scaduto', s.messaggio || 'L\'accesso a Home Assistant è scaduto: accedi di nuovo.', true); break;
      case 'errore': login('Accesso non riuscito', s.messaggio || 'Accesso non riuscito.', true); break;
      case 'irraggiungibile': problema('Home Assistant non raggiungibile', s.messaggio); break;
      case 'ponte': problema('Ponte non installato', s.messaggio); break;
      default: box.hidden = true;
    }
  }
  T.sulStato(mostra);
})();
