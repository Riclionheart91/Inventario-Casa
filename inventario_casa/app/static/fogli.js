/* Fogli dal basso: maniglia visibile, chiusura trascinando verso il basso, focus e tastiera.
   Vale per la scheda prodotto, la scheda di Condividi, etichetta, chat AI, i piccoli menu di scelta e «Azioni in attesa».
   Tutto e facoltativo: se qualcosa non e supportato i fogli si chiudono come prima, con il loro pulsante. */
(function () {
  'use strict';
  var SEL = '#scheda,#offscheda,#etichetta,#chat-ai,#ricette,#pick,#coda-foglio';
  var SOGLIA = 110;      // px trascinati verso il basso oltre i quali il foglio si chiude
  var VELOCE = 0.55;     // px/ms: un gesto rapido chiude anche con meno spazio
  var ZONA = 48;         // px in alto (maniglia e barra del titolo) da cui si puo sempre trascinare
  var NO_TRASC = 'input,textarea,select,[contenteditable],.no-trascina';
  var $ = function (id) { return document.getElementById(id); };
  function ridotto() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function vib(t) { try { if (window.haptic) window.haptic(t || 'tic'); } catch (e) { /* mai bloccante */ } }
  function eMenu(f) { return f.id === 'pick' || f.id === 'coda-foglio'; }
  function mossa(f) { return eMenu(f) ? (f.querySelector('.pk') || f) : f; }
  function visibile(f) { return !f.hidden && f.isConnected; }
  function aperti() { return Array.prototype.filter.call(document.querySelectorAll(SEL), visibile); }
  function inAlto() {   // il foglio piu in primo piano (z-index piu alto, a parita l'ultimo nella pagina)
    var best = null, z = -1;
    aperti().forEach(function (f) { var v = parseInt(getComputedStyle(f).zIndex, 10) || 0; if (v >= z) { z = v; best = f; } });
    return best;
  }
  function chiudi(f) {   // usa sempre il pulsante del foglio: cosi restano valide le sue regole (es. salvataggio automatico)
    if (f.id === 'scheda') { var c = $('sc-close'); if (c) c.click(); else f.hidden = true; return; }
    if (eMenu(f)) { f.click(); if (f.isConnected) f.remove(); return; }
    var b = f.querySelector('.sc-bar .sq'); if (b) b.click(); else f.remove();
  }

  /* ---------- maniglia ---------- */
  function maniglia(f) {
    var m = mossa(f); if (m.querySelector(':scope > .fg-maniglia')) return;
    var h = document.createElement('div'); h.className = 'fg-maniglia'; h.setAttribute('aria-hidden', 'true'); m.insertBefore(h, m.firstChild);
  }

  /* ---------- trascinamento ---------- */
  var g = null;
  function scorribile(n) { var o = getComputedStyle(n).overflowY; return (o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1; }
  function puoTrascinare(gg) {
    var t = gg.target; if (!t || !t.closest) return false;
    var m = gg.m, r = m.getBoundingClientRect();
    if (gg.y0 - r.top <= ZONA) return true;                       // maniglia e barra del titolo: sempre
    if (t.closest(NO_TRASC)) return false;                         // campi di testo: niente
    for (var n = t; n && n !== gg.f.parentNode; n = n.parentNode) {   // dentro il foglio: solo se nessun contenitore e scorso verso il basso
      if (n.nodeType === 1 && scorribile(n) && n.scrollTop > 0) return false;
      if (n === gg.f) break;
    }
    return true;
  }
  function muovi(gg, dy) {
    dy = Math.max(0, dy); gg.dy = dy; gg.m.style.transform = 'translate3d(0,' + dy + 'px,0)';
    if (eMenu(gg.f)) gg.f.style.backgroundColor = 'rgba(0,0,0,' + (0.55 * Math.max(0, 1 - dy / Math.max(1, gg.m.offsetHeight))) + ')';
  }
  function pulisci(gg) { gg.m.style.transition = ''; gg.m.style.transform = ''; gg.f.style.backgroundColor = ''; }
  function fine(gg, annullato) {
    var chiudere = !annullato && (gg.dy > SOGLIA || (gg.dy > 40 && gg.v > VELOCE));
    if (!chiudere) {
      if (gg.dy > 0 && !ridotto()) { gg.m.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; gg.m.style.transform = 'translate3d(0,0,0)'; setTimeout(function () { pulisci(gg); }, 240); }
      else pulisci(gg);
      return;
    }
    var fatto = false;
    function via() { if (fatto) return; fatto = true; vib('tic'); chiudi(gg.f); setTimeout(function () { pulisci(gg); }, 30); }
    if (ridotto()) { via(); return; }
    gg.m.style.transition = 'transform .2s ease-in'; gg.m.style.transform = 'translate3d(0,110%,0)';
    if (eMenu(gg.f)) gg.f.style.backgroundColor = 'rgba(0,0,0,0)';
    setTimeout(via, 210);
  }
  function inizio(f, x, y, target, mouse) {
    if (g) return; var m = mossa(f);
    g = { f: f, m: m, x0: x, y0: y, target: target, ok: null, drag: false, dy: 0, v: 0, ly: y, lt: Date.now(), mouse: !!mouse };
  }
  function sposta(x, y, ev) {
    if (!g) return;
    var dy = y - g.y0, dx = x - g.x0;
    if (!g.drag) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      g.ok = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && puoTrascinare(g);
      if (!g.ok) { g = null; return; }
      g.drag = true; g.m.style.transition = 'none';
    }
    if (ev && ev.cancelable) ev.preventDefault();
    var now = Date.now(), dt = now - g.lt; if (dt > 0) g.v = 0.6 * g.v + 0.4 * ((y - g.ly) / dt); g.ly = y; g.lt = now;
    muovi(g, dy);
  }
  function rilascia(annullato) { var gg = g; g = null; if (gg && gg.drag) fine(gg, annullato); }

  function aggancia(f) {
    if (f._fg) return; f._fg = true;
    f.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { if (g) { var gg = g; g = null; if (gg.drag) fine(gg, true); } return; }
      var t = e.touches[0]; inizio(f, t.clientX, t.clientY, e.target, false);
    }, { passive: true });
    f.addEventListener('touchmove', function (e) { if (g && !g.mouse) sposta(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    f.addEventListener('touchend', function () { if (g && !g.mouse) rilascia(false); }, { passive: true });
    f.addEventListener('touchcancel', function () { if (g && !g.mouse) rilascia(true); }, { passive: true });
    f.addEventListener('mousedown', function (e) {   // con il mouse si trascina solo dalla maniglia/barra del titolo
      if (e.button !== 0) return; var r = mossa(f).getBoundingClientRect();
      if (e.clientY - r.top > ZONA || (e.target.closest && e.target.closest('button,a,input,textarea,select,label'))) return;
      inizio(f, e.clientX, e.clientY, e.target, true);
      var mm = function (ev) { sposta(ev.clientX, ev.clientY, ev); };
      var mu = function () { document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', mu); rilascia(false); };
      document.addEventListener('mousemove', mm); document.addEventListener('mouseup', mu);
    });
  }

  /* ---------- focus: all'apertura entra nel foglio, alla chiusura torna dov'era ---------- */
  var noti = [], ultimo = null;   // noti: [{ f, apri }]; ultimo: l'ultimo elemento toccato fuori dai fogli (a cui tornare alla chiusura)
  function memo(e) { var t = e.target && e.target.closest ? e.target.closest('button,a,input,select,textarea,[tabindex]') : null; if (t && !t.closest(SEL)) ultimo = t; }
  document.addEventListener('focusin', memo); document.addEventListener('click', memo, true);
  function primoFocus(f) {
    var m = mossa(f); if (m.contains(document.activeElement)) return;
    var c = m.querySelector('.sc-bar .sq, button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled])');
    if (c) try { c.focus({ preventScroll: true }); } catch (e) { /* ok */ }
  }
  function sale(f) {   // i menu salgono dal basso (scheda e Condividi lo fanno gia in ios.js)
    if (!eMenu(f) || ridotto()) return; var m = mossa(f);
    if (m.animate) m.animate([{ transform: 'translate3d(0,100%,0)' }, { transform: 'translate3d(0,0,0)' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function controlla() {
    var ora = aperti();
    ora.forEach(function (f) {
      aggancia(f); maniglia(f);
      if (!noti.some(function (n) { return n.f === f; })) {
        var apri = ultimo; if (apri && (!apri.isConnected || ora.some(function (o) { return o.contains(apri); }))) apri = null;
        noti.push({ f: f, apri: apri }); sale(f); setTimeout(function () { primoFocus(f); }, 0);
      }
    });
    noti = noti.filter(function (n) {
      if (ora.indexOf(n.f) >= 0) return true;
      if (n.apri && n.apri.isConnected && !n.apri.hidden && !aperti().length) try { n.apri.focus({ preventScroll: true }); } catch (e) { /* ok */ }
      return false;
    });
  }
  new MutationObserver(controlla).observe(document.body, { childList: true });
  var sc = $('scheda'); if (sc) new MutationObserver(controlla).observe(sc, { attributes: true, attributeFilter: ['hidden'] });
  controlla();

  /* ---------- tastiera: Esc chiude, Tab resta dentro il foglio ---------- */
  document.addEventListener('keydown', function (e) {
    var f = inAlto(); if (!f) return;
    if (e.key === 'Escape') { e.preventDefault(); chiudi(f); return; }
    if (e.key !== 'Tab') return;
    var m = mossa(f), els = Array.prototype.filter.call(m.querySelectorAll('button,[href],input,select,textarea,[tabindex]'), function (x) { return !x.disabled && !x.hidden && x.tabIndex >= 0 && x.offsetParent !== null; });
    if (!els.length) return;
    var i = els.indexOf(document.activeElement), ult = els.length - 1;
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); els[ult].focus(); }
    else if (!e.shiftKey && (i === ult || i < 0)) { e.preventDefault(); els[0].focus(); }
  });
})();
