/* «Cosa cucino?»: foglio con le ricette proposte dall'AI in base all'inventario. Sola lettura. */
(function () {
  'use strict';
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  window.apriRicette = function (api, toast) {
    var old = document.getElementById('ricette'); if (old) old.remove();
    var ov = el('div'); ov.id = 'ricette'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'ric-tit');
    var bar = el('div', 'sc-bar'), tt = el('b', '', 'Cosa cucino?'), x = el('button', 'sq fine', 'Fine'); tt.id = 'ric-tit'; x.type = 'button';
    bar.appendChild(el('span', '')); bar.appendChild(tt); bar.appendChild(x);
    var corpo = el('div', 'sc-body'), form = el('form', 'ric-form'), inp = document.createElement('input');
    inp.type = 'text'; inp.maxLength = 200; inp.placeholder = 'Es. veloce, vegetariano, per 4'; inp.setAttribute('aria-label', 'Preferenze (facoltative)'); inp.enterKeyHint = 'go';
    var ok = el('button', 'btn primary', 'Proponi ricette'); ok.type = 'submit';
    form.appendChild(inp); form.appendChild(ok); corpo.appendChild(form);
    corpo.appendChild(el('p', 'note', 'L\'AI usa i prodotti che hai in inventario, partendo da quelli che scadono prima. Controlla sempre allergeni e stato degli alimenti.'));
    var esito = el('div', 'ric-esito'); esito.setAttribute('aria-live', 'polite'); corpo.appendChild(esito);
    ov.appendChild(bar); ov.appendChild(corpo); document.body.appendChild(ov);
    var giro = 0, ultima = null;
    x.addEventListener('click', function () { ov.remove(); });
    function scheda(r) {
      var c = el('article', 'card ric'); c.appendChild(el('h2', '', r.titolo));
      var info = [r.minuti ? r.minuti + ' min' : '', r.porzioni ? r.porzioni + (r.porzioni === 1 ? ' porzione' : ' porzioni') : ''].filter(Boolean).join(' · ');
      if (info) c.appendChild(el('div', 'm', info));
      c.appendChild(el('p', '', 'Hai già: ' + r.usa.join(', ')));
      if (r.manca.length) c.appendChild(el('p', 'ric-manca', 'Ti manca: ' + r.manca.join(', ')));
      var ol = el('ol'); r.passi.forEach(function (p) { ol.appendChild(el('li', '', p)); }); c.appendChild(ol);
      return c;
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault(); inp.blur();
      var q = inp.value.trim(); giro = q === ultima ? giro + 1 : 0; ultima = q;   // stessa richiesta un'altra volta = altre idee
      ok.disabled = true; esito.textContent = ''; esito.appendChild(el('p', 'note', 'Sto pensando…'));
      api('POST', 'api/ricette', { richiesta: q, giro: giro }).then(function (r) {
        esito.textContent = ''; r.ricette.forEach(function (v) { esito.appendChild(scheda(v)); });
        if (r.scaduti) esito.appendChild(el('p', 'note warn', 'Non ho considerato i pezzi già scaduti (' + r.scaduti + (r.scaduti === 1 ? ' prodotto' : ' prodotti') + '): li vedi in «Da fare».'));
        ok.textContent = 'Altre idee';
      }).catch(function (er) { esito.textContent = ''; ultima = null; toast('Non riuscito: ' + er.message, true); })
        .then(function () { ok.disabled = false; });
    });
    inp.addEventListener('input', function () { ok.textContent = inp.value.trim() === ultima ? 'Altre idee' : 'Proponi ricette'; });
  };
})();
