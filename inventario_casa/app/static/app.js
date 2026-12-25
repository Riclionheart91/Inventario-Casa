(function () {
  'use strict';
  var MOCK = new URLSearchParams(location.search).get('mock') === '1';
  var TIPI = [['Carico', 'Carico'], ['Scarico', 'Scarico'], ['Sposta', 'Move'], ['Cambia categoria', 'Cng']]; // [etichetta, valore inviato]
  var LUOGHI = ['Casa', 'Cantina'];
  var ICON = {
    mov: '<path d="M5 12h14M12 5v14"/>',
    ctrl: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    stock: '<path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
    spesa: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h3l2.5 11h10L21 7H7"/>',
    bozze: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M5 13l2-8h10l2 8v6H5z"/>',
    prod: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    appr: '<path d="M5 13l4 4L19 7"/>',
    off: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 21h14"/>',
    imp: '<circle cx="12" cy="12" r="3"/>'
  };
  var TABS = [['mov', '+/-', 'Movimento +/-'], ['stock', 'Stock', 'Stock'], ['ctrl', 'Controllo', 'Controllo inventario'], ['prod', 'Prodotti', 'Tutti i prodotti'], ['spesa', 'Spesa', 'Spesa'], ['bozze', 'Da fare', 'Da fare'], ['off', 'Condividi', 'Condividi su Open Food Facts'], ['imp', 'Impostazioni', 'Impostazioni']];
  var $ = function (id) { return document.getElementById(id); };
  var st = { tipo: 'Carico', luogo: 'Casa', qta: 1, known: null, giac: [], riga: 0, cats: null, ro: true, fotoBlob: null, stock: [], filtro: 'Tutti', tab: 'mov' };

  /* ---------- API (con mock) ---------- */
  var MOCKDB = { regole: ['Le uova vanno in Frigorifero'],
    prod: { '8002795002995': { prodotto: 'Latte UHT intero', categoria: 'Dispensa', sottocategoria: 'Bevande' }, '8000500310427': { prodotto: 'Nutella 450 g', categoria: 'Dispensa', sottocategoria: 'Snack e Dolci' } },
    stock: [
      { barcode: 8002795002995, nome: 'Latte fresco intero', marca: 'Granarolo', conf: '1 l', img: "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect width='200' height='200' fill='white'/%3E%3Crect x='60' y='30' width='80' height='140' rx='12' fill='%23c0392b'/%3E%3Crect x='72' y='70' width='56' height='50' fill='white'/%3E%3C/svg%3E", categoria: 'Frigorifero', sotto: 'Latticini', tipo: 'Latte', luogo: 'Casa', qta: 3, minima: 1 },
      { nome: 'Burro', categoria: 'Frigorifero', sotto: 'Latticini', tipo: 'Burro', luogo: 'Casa', qta: 1, minima: 2 },
      { nome: 'Latte UHT intero', categoria: 'Dispensa', sotto: 'Bevande', tipo: 'Latte', luogo: 'Casa', qta: 6, minima: 2 },
      { nome: 'Pasta di semola', categoria: 'Dispensa', sotto: 'Pasta e riso', luogo: 'Casa', qta: 9, minima: 3 },
      { nome: 'Sale fino', categoria: 'Dispensa', sotto: 'Condimenti e Sale', luogo: 'Casa', qta: 2, minima: 1 },
      { nome: 'Acqua naturale', categoria: 'Cantina', sotto: 'Bevande', luogo: 'Cantina', qta: 12, minima: 6 },
      { nome: 'Birra', categoria: 'Cantina', sotto: 'Bevande', luogo: 'Cantina', qta: 8, minima: 0 }
    ],
    appr: [
      { id: 'P_1', genere: 'P', gruppo: 'Prodotti da correggere', titolo: 'Si & No Mais', prima: 'Si & No Mais · Dispensa › Snack e Dolci', dopo: 'Gallette di mais · Dispensa › Snack e Dolci · tipo Galletta', sicurezza: 100, motivo: 'Snack a base di mais soffiato, classificabile come galletta.', prodotti: ['Si & No Mais · Si & No · 100 g'], campi: { nome: 'Gallette di mais', categoria: 'Dispensa', sottocategoria: 'Snack e Dolci', tipo: 'Galletta' } },
      { id: 'P_2', genere: 'P', gruppo: 'Prodotti da correggere', titolo: 'Latte UHT', prima: 'Latte UHT · Dispensa › Bevande', dopo: 'Latte UHT · Frigorifero › Latticini', sicurezza: 82, motivo: 'Attenzione: il latte UHT chiuso resta in dispensa.', prodotti: ['Latte UHT · Parmalat · 1 L'], campi: { nome: 'Latte UHT', categoria: 'Frigorifero', sottocategoria: 'Latticini', tipo: 'Latte' } },
      { id: 'T_Uova', genere: 'T', gruppo: 'Nuovi tipi', titolo: 'Nuovo tipo: Uova', prima: '', dopo: 'Tipo Uova', sicurezza: null, motivo: "L'AI vuole creare questo tipo di prodotto.", prodotti: ['Uova fresche · Aia · 6 pz', 'Uova bio · Fattoria · 4 pz'], campi: { tipo: 'Uova', scorta_min: 0 } }
    ],
    spesa: { finiti: 1, in_esaurimento: 1, presto: [{ tipo: 'Caffè', giacenza: 2, giorni: 6 }], voci: [
      { tipo: 'Burro', categoria: 'Frigorifero', sottocategoria: 'Latticini', giacenza: 0, minima: 2, stato: 'FINITO', dettaglio: 'Casa 0 (1 codice)', barcode: 8002795002995, prodotto: 'Burro', immagine: '' },
      { tipo: 'Latte', categoria: 'Dispensa', sottocategoria: 'Bevande', giacenza: 2, minima: 2, stato: 'STA_FINENDO', dettaglio: 'Casa 2 (2 codici)', barcode: 8002795002995, prodotto: 'Latte UHT intero', immagine: '' }
    ] },
    bozze: [
      { id: 'b1', barcode: '8004444444444', foto: 'https://drive.example/foto', nome: 'Biscotti frollini', marca: 'Mulino', confezione: '300 g', categoria: 'Dispensa', sottocategoria: 'Snack e Dolci', tipo: 'Biscotti', immagine: '', stato: 'PRONTA', fonte: 'Foto (AI)', nota: '', location: 'Casa', movimento: 'Carico', quantita: 2 },
      { id: 'b2', barcode: '8005555555555', foto: '', nome: '', marca: '', confezione: '', categoria: '', sottocategoria: '', tipo: '', immagine: '', stato: 'NON_TROVATO', fonte: '', nota: 'Codice non trovato. Aggiungi una foto o scrivi a mano.', location: 'Cantina', movimento: 'Carico', quantita: 1 }
    ]
  };
  if (MOCK && /[?&]vuoto=1/.test(location.search)) { MOCKDB.bozze = []; MOCKDB.appr = []; }   // prova: niente da inserire ne da approvare
  function mockApi(method, path, body) {
    var m;
    var m;
    if (path === 'api/stock') return MOCKDB.stock;
    if (path === 'api/prodotti') return MOCKDB.stock.map(function (e) { return Object.assign({}, e, { qta: e.qta, posti: [{ luogo: e.luogo, qta: e.qta }].concat(e.nome.length % 2 ? [{ luogo: 'Cantina', qta: 1 }] : []) }); }).concat([{ barcode: 1, nome: 'Aceto balsamico', marca: 'Ponti', conf: '500 ml', tipo: 'Aceto', categoria: 'Dispensa', sotto: 'Condimenti e Sale', img: '', qta: 0, minima: 1 }]).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    if (/^api\/scheda\//.test(path)) return { carichi: [{ luogo: 'Casa', qta: 4, caricato: '20/11/2026', scadenza: '01/03/2027', giorni: 100 }, { luogo: 'Cantina', qta: 1, caricato: '12/11/2026', scadenza: '', giorni: null }, { luogo: 'Casa', qta: 2, caricato: '10/11/2026', scadenza: '25/11/2026', giorni: 4 }], barcode: 8002795002995, nome: 'Latte fresco intero', marca: 'Granarolo', confezione: '1 l', categoria: 'Frigorifero', sottocategoria: 'Latticini', tipo: 'Latte', immagine: MOCKDB.stock[0].img, dettagli: '🌍 Italia', punteggi: 'Nutri 🟢 B  |  NOVA 🏭 1  |  Eco 🌿 A', composizione: '🧪 Ingredienti: Latte fresco pastorizzato intero (origine: Italia), sale.  —  ⚠️ Allergeni: latte, soia  —  🏷️ en:green-dot', free_from: '🥗 Vegetariano', nutrizione: '🔥 64 kcal  |  🫙 3.6 g grassi  |  🍬 4.9 g zuccheri  |  🧂 0.1 g sale', smaltimento: '📦 Carta  🧴 Plastica PP  🫙 Vetro', aggiornato: '21/03/2026', scorta_minima: 1, totale: 3, giacenze: [{ luogo: 'Casa', categoria: 'Frigorifero', qta: 3, minima: 1 }, { luogo: 'Cantina', categoria: 'Bevande', qta: 2, minima: 0 }] };
    if ((m = /^api\/prodotto\/(.+)$/.exec(path))) { var p = MOCKDB.prod[decodeURIComponent(m[1])]; return p ? Object.assign({ found: true }, p) : { found: false }; }
    if (/^api\/cerca\//.test(path)) return decodeURIComponent(path.slice(10)) === '9999999999999' ? { found: false } : { found: true, nome: 'Crema Spalmabile Alle Nocciole', marca: 'Ferrero', confezione: '450 g', immagine: MOCKDB.stock[0].img, fonte: 'Open Food Facts', composizione: '', nutrizione: '', punteggi: '' };
    if (/^api\/prodotto\/.+\/tipo$/.test(path)) return { ok: true, tipo: (body && body.tipo) || '', nuovo: false };
    if (/^api\/prodotto\/.+\/dati$/.test(path)) return { ok: true, movimenti_aggiornati: 0 };
    if (path === 'api/tipi') return ['Crema spalmabile', 'Latte', 'Pasta'];
    if (method === 'POST' && path === 'api/prodotto') return { ok: true };
    if (path === 'api/config') return { url_sicuro: '', sola_lettura: false, ai: true, shortcut_spesa: 'Spesa AppSheet' };
    if (path === 'api/suggerisci') return { ai: true, categoria: 'Dispensa', sottocategoria: 'Snack e Dolci', tipo: 'Crema spalmabile', tipo_nuovo: false };
    if (path === 'api/categorie') return [{ categoria: 'Dispensa', sottocategorie: ['Pasta e Riso', 'Bevande', 'Snack e Dolci'] }, { categoria: 'Frigorifero', sottocategorie: ['Latticini'] }, { categoria: 'Cantina', sottocategorie: ['Bevande'] }];
    if (method === 'PATCH') return { ok: true, movimenti_aggiornati: 3 };
    if (method === 'POST' && path === 'api/tipi/scorta') return { ok: true, tipo: body.tipo, scorta_minima: body.scorta };
    if (path === 'api/movimento' && body && body.quantita === 77) { var eh = new Error('Quantità non valida (prova)'); eh.http = 400; throw eh; }   // solo prova: un errore HTTP
    if (path === 'api/movimento') return { ok: true, nuovo: !!(body && body.foto) };
    if (path === 'api/arricchimento') return { ultimo: '2026-10-30', in_corso: false, attivo: false, sola_lettura: false, rapporto: { cercati: 12, completati: 7, non_trovati: 5, campi_scritti: 21, tradotti: 4, traduzioni_fallite: 0 } };
    if (path === 'api/revisione') return { ultima: '2026-04-30', aperte: 3, in_corso: false, dovuta: true, riepilogo: '5 voci: 2 con correzione proposta, 3 solo da leggere', sola_lettura: false };
    if (path === 'api/revisione/avvia') return { ok: true };
    if (path === 'api/arricchimento/avvia') return { ok: true, avviato: true };
    if (path === 'api/off/confronti') return [{ barcode: '8002795002995', nome: 'Latte fresco intero', progetto_nome: 'Open Food Facts', voci: [
      { campo: 'nome', etichetta: 'Nome', nostro: 'Latte fresco intero', off: 'Latte Fresco Alta Qualità Intero', azioni: ['foglio', 'nessuna'], suggerita: 'foglio' },
      { campo: 'confezione', etichetta: 'Confezione', nostro: '1 l', off: '', azioni: ['off', 'nessuna'], suggerita: 'off' },
      { campo: 'ingredienti', etichetta: 'Ingredienti', nostro: '', off: 'Latte intero pastorizzato. Può contenere tracce di lattosio e di altre proteine animali, come indicato dal produttore sulla confezione originale.', azioni: ['foglio', 'nessuna'], suggerita: 'foglio' }] }];
    if (path.indexOf('api/off/confronti/applica') === 0) return { ok: true, avviato: 1 };
    if (path === 'api/impostazioni') {   // prova: una impostazione per tipo (scelta a 3 voci, a 7 voci, interruttori, numero, ora); i valori si ricordano finche la pagina resta aperta
      var MI = MOCKDB.imp || (MOCKDB.imp = { tema: 'auto', ai_sospesa: false, scad_giorni: 0, scorte_avviso: true, riepilogo_giorno: 'dom', scad_ora: '08:00', testo: 'normale' });
      if (method === 'POST' && body && body.valori) Object.keys(body.valori).forEach(function (k) { MI[k] = body.valori[k]; });
      if (method !== 'GET') return { valori: Object.assign({}, MI) };
      var GG = [['lun', 'Lun'], ['mar', 'Mar'], ['mer', 'Mer'], ['gio', 'Gio'], ['ven', 'Ven'], ['sab', 'Sab'], ['dom', 'Dom']];
      return { schema: [{ k: 'tema', tipo: 'scelta', default: 'auto', opzioni: [['auto', 'Automatico'], ['scuro', 'Scuro'], ['chiaro', 'Chiaro']], sch: 'asp', et: 'Tema', desc: '' }, { k: 'ai_sospesa', tipo: 'bool', default: false, sch: 'ai', et: 'Sospendi l\'AI', desc: 'Ferma le chiamate a Gemini.' }, { k: 'scad_giorni', tipo: 'numero', default: 0, min: 0, max: 60, sch: 'avv', et: 'Giorni di anticipo', desc: '' }, { k: 'scorte_avviso', tipo: 'bool', default: true, sch: 'avv', et: 'Avvisa quando una scorta è bassa', desc: 'Una notifica al giorno con i prodotti sotto la soglia.' }, { k: 'riepilogo_giorno', tipo: 'scelta', default: 'dom', opzioni: GG, sch: 'avv', et: 'Giorno del riepilogo', desc: '' }, { k: 'scad_ora', tipo: 'ora', default: '', sch: 'avv', et: 'Ora dell\'avviso scadenze', desc: 'Vuoto = usa l\'opzione dell\'add-on.' }], valori: Object.assign({}, MI) };
    }
    if (/^api\/etichetta\//.test(path)) { var cvm = window.eanEtichetta ? window.eanEtichetta('2999738560932', 'Latte fresco intero') : null; return { png: cvm ? cvm.toDataURL('image/png').split(',')[1] : '', barcode: 'PERS482915307', nome: 'Latte fresco intero', posizione: 'Cantina', testa: 96, lunghezza: 280, stampante: true }; }
    if (/^api\/stampa\//.test(path)) return { ok: true };
    if (path === 'api/scadenza/foto') return { data: '2027-08-31', testo: 'PREF. ENTRO FINE 08/2027', mese_solo: true, sicurezza: 0.9 };
    if (method === 'DELETE' && /^api\/prodotto\//.test(path)) return { ok: true, prodotti: 1, movimenti: 2, alias: 0 };
    if (/^api\/ai\/casa\//.test(path)) return { prompt: 'Ho preparato in casa questo prodotto…\nNome: Marmellata della nonna', ai: true };
    if (path === 'api/ai/casa') return { testo: 'Ecco le stime.\n```json\n{}\n```', scheda: { composizione: '🧪 Ingredienti: albicocche, zucchero', nutrizione: '🔥 250 kcal  |  🍬 60 g zuccheri', dettagli: '🤖 Stime indicative dell\'AI  |  Durata: 12 mesi' } };
    if (/\/info$/.test(path)) return { ok: true };
    if (path === 'api/codici' && method === 'GET') return [{ codice: 'PERS482915307', nome: 'Marmellata della nonna', creato: '2026-11-15 20:50', prodotto: '', nel_catalogo: false, alias_di: '', usato: false }];
    if (path === 'api/codici/nuovo') return { codice: 'PERS730419562', nome: (body && body.nome) || '', creato: '2026-11-15 20:51' };
    if (path.indexOf('api/codici/') === 0) return { ok: true };
    if (path === 'api/off/rimanda') return { ok: true, rimandati: 1 };
    if (path === 'api/off/nascosti') return [{ barcode: '8001111111111', nome: 'Pasta integrale', stato: 'ignorato', quando: '2026-11-01T10:00:00', progetto_nome: 'Open Food Facts', tipo: 'invio' }];
    if (path === 'api/off/ripristina') return { ok: true, ripristinati: 1 };
    if (path.indexOf('api/off/confronti/') === 0) return { ok: true };
    if (path === 'api/off/lista') return [{ barcode: '8001234567890', nome: 'Crocchette gatto sterilizzato', marca: 'Miglior Gatto', confezione: '1,5 kg', categoria: 'Animali', sottocategoria: 'Gatto', tipo: 'Crocchette', immagine: '', progetto: 'pet', progetto_nome: 'Open Pet Food Facts', foto: false }, { barcode: '8009876543210', nome: 'Detersivo piatti limone', marca: 'Svelto', confezione: '750 ml', categoria: 'Casa', sottocategoria: 'Pulizia', tipo: 'Detersivo piatti', immagine: '', progetto: 'products', progetto_nome: 'Open Products Facts', foto: false }];
    if (path === 'api/off') return { configurato: true, in_corso: false, controllati: 0, totale: 0, ultimo: '2026-11-08T03:00:00', presenti: 40, inviati: 2, ignorati: 1, sola_lettura: false, progetti: { food: 'Open Food Facts', pet: 'Open Pet Food Facts', products: 'Open Products Facts', beauty: 'Open Beauty Facts' } };
    if (path === 'api/off/invia') return { esiti: [{ barcode: '8001234567890', ok: true, messaggio: 'Inviato a Open Pet Food Facts. Senza foto.' }] };
    if (path.indexOf('api/off/scheda/') === 0) return { barcode: '8001234567890', progetto: 'pet', progetto_nome: 'Open Pet Food Facts', campi: { nome: 'Crocchette gatto sterilizzato', marca: '', confezione: '1,5 kg', descrizione: '', categorie: '', etichette: '', ingredienti: '', allergeni: '', origine: '', imballaggio: '' }, manca: ['marca', 'ingredienti', 'foto'], fonte: '', arricchito: false, foto: false, immagine_web: '', modificati: [] };
    if (path.indexOf('api/off/') === 0) return { ok: true };
    if (path === 'api/foto_url') return { ok: true, id: 'AI' };
    if (path === 'api/foto') return { ok: true, id: 'mock-foto' };
    if (path === 'api/approvazioni') return MOCKDB.appr.slice();
    if ((m = /^api\/approvazioni\/(.+)$/.exec(path))) { MOCKDB.appr = MOCKDB.appr.filter(function (x) { return x.id !== decodeURIComponent(m[1]); }); return { ok: true }; }
    if (path === 'api/spesa') return MOCKDB.spesa;
    if (path === 'api/bozze') return MOCKDB.bozze.slice();
    if (path === 'api/avvisi') return { servizio: 'mobile_app_telefono', giorni: 7, ora: '08:00', ultimo: '2026-11-01' };
    if (path === 'api/foglio/riordina') return { ok: true, riepilogo: ['schede in ordine'] };
    if (path === 'api/avvisi/prova') return { inviata: true };
    if (path === 'api/ai/uso') return { giorni: 7, oggi: 12, memoria: 48, compiti: [{ compito: 'classificazione', richieste: 40, dalla_memoria: 14, errori: 1, ms_medi: 1400 }, { compito: 'ricerca web', richieste: 9, dalla_memoria: 2, errori: 2, ms_medi: 6200 }], esiti: { P: { approvate: 12, corrette: 3, rifiutate: 2 }, T: { approvate: 4, corrette: 0, rifiutate: 1 } } };
    if (path === 'api/regole') { if (body && body.testo) { MOCKDB.regole.push(body.testo); } return MOCKDB.regole.slice(); }
    if (path === 'api/regole/elimina') { MOCKDB.regole = MOCKDB.regole.filter(function (r) { return r !== body.testo; }); return MOCKDB.regole.slice(); }
    if (path === 'api/regole/suggerisci') return [{ chiave: 'tipo|pasta', testo: 'La pasta va sempre in Dispensa, tra Pasta e Riso.', n: 10, tot: 10, prodotti: ['Fusilli · Garofalo', 'Penne · Garofalo'] }, { chiave: 'corr|a>b', testo: 'Le bibite non vanno in Frigorifero ma in Bevande e Cantina.', n: 2, tot: 2, prodotti: ['Birra', 'Coca Cola'] }];
    if (path === 'api/ai/modelli') return { modelli: [{ nome: 'gemini-3.5-flash-lite', ok: true, ms: 900, ricerca: true }, { nome: 'gemini-3.6-flash', ok: false, ms: 0, errore: 'HTTPError 429 quota' }], consigliati: { leggero: 'gemini-3.5-flash-lite', potente: '' } };
    if (path === 'api/ricerca/prova') return { fonte: 'DuckDuckGo', risultati: 6, primo: 'Spaghetti n.5 Barilla — https://www.esempio.it/p', errore: '' };
    if (path === 'api/regole/scarta') return { ok: true };
    if (path === 'api/ai/memoria/svuota') return { svuotate: 48 };
    if (path === 'api/ricette') return { scaduti: 1, usati: 14, ricette: [{ titolo: 'Frittata al latte', minuti: 15, porzioni: 2, usa: ['Latte UHT intero', 'Uova fresche'], manca: ['Parmigiano'], passi: ['Sbatti le uova con il latte.', 'Cuoci in padella 4 minuti per lato.'] }] };
    if (path === 'api/scadenze') return [{ barcode: 8002795002995, nome: 'Latte fresco intero', marca: 'Granarolo', luogo: 'Casa', qta: 2, scadenza: '03/11/2026', giorni: 2, stato: 'IN_SCADENZA' }, { barcode: 1, nome: 'Yogurt greco', marca: '', luogo: 'Casa', qta: 1, scadenza: '30/10/2026', giorni: -2, stato: 'SCADUTO' }];
    if ((m = /^api\/bozze\/([^/]+)\/(salva|conferma|scarta)$/.exec(path))) { if (m[2] !== 'salva') MOCKDB.bozze = MOCKDB.bozze.filter(function (x) { return x.id !== m[1]; }); return { ok: true }; }
    throw new Error('Percorso sconosciuto: ' + path);
  }
  function errTesto(j, st) {   // il server manda un testo, oppure (errori di formato) un elenco di oggetti
    var d = j && (j.errore || j.detail || j.error);
    if (Array.isArray(d)) d = d.map(function (x) { return x && x.msg ? ((x.loc || []).slice(1).join('.') + ' ' + x.msg).trim() : String(x); }).join('; ');
    return (d && typeof d === 'object') ? JSON.stringify(d) : (d || ('Errore ' + st));
  }
  /* Punto unico della rete. Di norma e fetch verso lo stesso indirizzo; la versione su Pages (trasporto.js) imposta window.INV_RETE,
     una funzione con la stessa firma di fetch(url, opzioni) che restituisce una Response, e le chiamate passano da Home Assistant. */
  function rete(url, opt) { return (window.INV_RETE || window.fetch.bind(window))(url, opt); }
  window.INV_FETCH = rete;
  function chiama(method, path, body, raw, form) {   // una richiesta vera, senza coda
    if (MOCK && method !== 'GET') (window.__log = window.__log || []).push([method, path, body]);
    if (MOCK) return new Promise(function (res, rej) { setTimeout(function () {
      if (navigator.onLine === false) { rej(new TypeError('Failed to fetch')); return; }   // prova senza backend: finta assenza di rete
      try { res(mockApi(method, path, raw ? null : body)); } catch (e) { rej(e); } }, 120); });
    var opt = { method: method, headers: {} };
    if (form) opt.body = form;
    if (raw) { opt.body = raw; opt.headers['Content-Type'] = raw.type || 'application/octet-stream'; }
    else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    return rete('./' + path, opt).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { var e = new Error(errTesto(j, r.status)); e.http = r.status; throw e; });
      return r.json();
    });
  }
  /* Coda delle scritture senza rete (offline.js). Solo i percorsi dell'elenco chiaro; tutto il resto resta online. */
  var OFF = window.InvOffline, CODA = null;
  if (OFF) CODA = OFF.creaCoda({
    storage: (function () { try { return window.localStorage; } catch (e) { return null; } })(),
    online: function () { return navigator.onLine; },
    invia: function (it) { return chiama(it.method, it.path, it.body); },
    inviata: function () { /* il riepilogo lo da inviatiTutti() */ },
    scartata: function (it, err) { try { ritiraDalVisto(it); } catch (e) { /* ok */ } toast('Azione in coda non riuscita e tolta: ' + it.label + ' — ' + (err && err.message ? err.message : 'errore') + '.', true); },
    cambio: function () { try { reteAggiorna(); } catch (e) { /* ok */ } }
  });
  function api(method, path, body, raw, form) {
    var scrive = method !== 'GET' && method !== 'HEAD';
    if (scrive && CODA && !raw && !form && CODA.scrivibile(method, path)) {
      var accoda = function () {
        var it; try { it = CODA.aggiungi(method, path, body); } catch (e) { return Promise.reject(e); }
        reteProva(1500); return Promise.resolve({ ok: true, in_coda: true, id: it.id });
      };
      if (CODA.conta() > 0 || navigator.onLine === false) {   // dietro altre azioni in attesa o senza rete: in coda (si mantiene l'ordine)
        var a = accoda(); if (navigator.onLine !== false) reteProva(300); return a;
      }
      return chiama(method, path, body, raw, form).then(function (r) { CODA.segnalaRete(true); return r; }, function (e) {
        if (CODA.eRete(e)) { CODA.segnalaRete(false); return accoda(); }
        throw e;
      });
    }
    return chiama(method, path, body, raw, form).then(function (r) { if (CODA && CODA.senzaRete()) CODA.segnalaRete(true); return r; }, function (e) {
      if (CODA && CODA.eRete(e)) { CODA.segnalaRete(false); var x = new Error('Serve la rete.'); x.rete = true; throw x; }
      throw e;
    });
  }

  /* ---------- utilità UI ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  var tt;
  function toast(msg, err) { var t = $('toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : ''); clearTimeout(tt); tt = setTimeout(function () { t.className = ''; }, 2800); }
  function note(node, msg, cls) { node.textContent = msg || ''; node.className = 'note' + (cls ? ' ' + cls : ''); }

  /* ---------- navigazione ---------- */
  /* Da inserire e Approvazioni compaiono nella barra solo quando c'e qualcosa da fare (o se ci si e gia dentro) */
  var NASCONDIBILI = { bozze: ['api/bozze', 'api/approvazioni', 'api/scadenze', 'api/off/confronti'], off: ['api/off/lista'] };
  var SECONDARIE = ['imp', 'ctrl', 'bozze', 'off'];   // non stanno nella barra: si aprono dall'ingranaggio (con il badge) e dalle Impostazioni, con «‹ Indietro»
  function tabVisibile(id) { return SECONDARIE.indexOf(id) < 0; }
  function idVisibili() { return TABS.map(function (t) { return t[0]; }).filter(tabVisibile); }
  function applicaNav() {
    var nav = $('nav'), n = 0;
    Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b) { var v = tabVisibile(b.dataset.tab); b.hidden = !v; if (v) n++; });
    nav.style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))'; navInd(0, false);
    badgeImp();
  }
  function nDaFare() { return ((st.n && st.n.bozze) || 0); }
  function nOff() { return ((st.n && st.n.off) || 0); }
  function badgeImp() {   // pallino con il numero sull'ingranaggio: quante cose aspettano in «Da fare» e «Condividi»
    var tot = nDaFare() + nOff(), b = $('imp-btn'), pill = $('imp-bdg'); if (!b || !pill) return;
    pill.hidden = !tot; pill.textContent = tot > 99 ? '99+' : String(tot);
    b.setAttribute('aria-label', tot ? 'Impostazioni, ' + tot + (tot === 1 ? ' cosa da fare' : ' cose da fare') : 'Impostazioni');
  }
  var contQuando = 0;
  function aggiornaConteggi(forza) {   // i badge: 5 richieste, quindi al massimo una volta al minuto (salvo dopo un'azione) e mai prima del primo disegno
    if (!forza && Date.now() - contQuando < 60000) return;
    contQuando = Date.now();
    st.n = st.n || {};
    Object.keys(NASCONDIBILI).forEach(function (id) {
      Promise.all(NASCONDIBILI[id].map(function (u) { return api('GET', u).then(function (l) { return (l || []).length; }); }))
        .then(function (n) { st.n[id] = n.reduce(function (a, b) { return a + b; }, 0); applicaNav(); }).catch(function () { /* resta com'e */ });
    });
  }
  function buildNav() {
    var nav = $('nav');
    TABS.forEach(function (t) {
      var b = el('button'); b.type = 'button'; b.dataset.tab = t[0];
      b.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[t[0]] + '</svg>';
      b.appendChild(document.createTextNode(t[1]));
      b.addEventListener('click', function () { show(t[0]); });
      nav.appendChild(b);
    });
    var ind = el('div', ''); ind.id = 'nav-ind'; ind.setAttribute('aria-hidden', 'true'); nav.appendChild(ind);
    applicaNav(); setTimeout(aggiornaConteggi, 1500);
  }
  /* campi di ricerca: una ✕ per svuotarli con un tocco */
  function aggiungiX(inp) {
    if (inp._x) return; inp._x = true;
    var w = inp.parentNode, b = el('button', 'clr', '✕'); b.type = 'button'; b.hidden = true; b.setAttribute('aria-label', 'Cancella la ricerca');
    w.classList.add('has-clr'); w.appendChild(b);
    var agg = function () { b.hidden = !inp.value; };
    inp.addEventListener('input', agg);
    b.addEventListener('click', function () { inp.value = ''; agg(); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); });
    agg();
  }
  document.querySelectorAll('input[type=search]').forEach(aggiungiX);
  function setStk() {   // altezza della barra fissa della pagina visibile: da li partono le categorie fisse
    var v = document.querySelector('.view:not([hidden]) .stk');
    document.documentElement.style.setProperty('--stk', (v ? v.offsetHeight : 0) + 'px');
  }
  if (window.ResizeObserver) {   // la barra cambia altezza (suggerimento chiuso, righe di filtri che compaiono): le categorie fisse la seguono
    var roStk = new ResizeObserver(function () { setStk(); });
    document.querySelectorAll('.stk').forEach(function (x) { roStk.observe(x); });
  }
  window.addEventListener('resize', function () { setStk(); });

  /* ---------- impostazioni (solo da qui, non nel menu) ---------- */
  var impTimer = null;
  function loadFoglio(box) {   // riordino del foglio Google: due tocchi (il secondo conferma)
    var c = el('div', 'card'); c.appendChild(el('h2', '', 'Riordino del foglio'));
    c.appendChild(el('p', 'm', 'Riordino profondo: elimina i fogli e le colonne calcolati da AppSheet, sposta nel foglio «archivio» le righe chiuse (bozze inserite, proposte già applicate), aggiunge le categorie e i tipi che mancano negli elenchi, mette in ordine schede e colonne e aggiunge intestazioni fisse, filtri, formato data e menu a tendina. Si può ripetere. Con la copia di sicurezza su Drive non si perde nulla.'));
    var b = el('button', 'btn', 'Riordina il foglio'); b.type = 'button'; b.disabled = st.ro; var pronto = false;
    if (st.ro) c.appendChild(el('p', 'm', 'Sola lettura attiva: spegnila nelle opzioni per riordinare.'));
    b.addEventListener('click', function () {
      if (!pronto) { pronto = true; b.textContent = 'Conferma: riordina ora'; b.className = 'btn primary'; setTimeout(function () { pronto = false; b.textContent = 'Riordina il foglio'; b.className = 'btn'; }, 8000); return; }
      b.disabled = true; b.textContent = 'Riordino in corso…';
      api('POST', 'api/foglio/riordina').then(function (r) { toast('Foglio riordinato.'); c.appendChild(el('p', 'm', 'Fatto: ' + (r.riepilogo || []).join(' · '))); })
        .catch(function (e) { toast('Non riuscito: ' + e.message, true); }).then(function () { b.disabled = false; b.textContent = 'Riordina il foglio'; b.className = 'btn'; pronto = false; });
    });
    c.appendChild(b); box.appendChild(c);
  }
  function loadAvvisi(box) {   // scadenze: stato dell'avviso e notifica di prova
    api('GET', 'api/avvisi').then(function (s) {
      var c = el('div', 'card'); c.appendChild(el('h2', '', 'Avviso scadenze'));
      c.appendChild(el('p', 'm', 'Ogni giorno, all\'ora scelta, una notifica di Home Assistant elenca i prodotti scaduti o in scadenza entro ' + s.giorni + ' giorni. La data si inserisce nel carico.'));
      [['Notifica', s.servizio ? 'notify.' + s.servizio.replace('notify.', '') : 'non impostata (opzione «scadenza_notifica»)'], ['Orario', s.ora], ['Ultimo invio', s.ultimo || 'mai']].forEach(function (x) { var p = el('p', 'm'); p.appendChild(el('b', '', x[0] + ': ')); p.appendChild(document.createTextNode(x[1])); c.appendChild(p); });
      var b = el('button', 'btn', 'Invia notifica di prova'); b.type = 'button'; b.disabled = !s.servizio;
      b.addEventListener('click', function () {
        b.disabled = true;
        api('POST', 'api/avvisi/prova').then(function () { toast('Notifica inviata.'); }).catch(function (e) { toast('Non inviata: ' + e.message, true); }).then(function () { b.disabled = false; });
      });
      c.appendChild(b); box.appendChild(c);
    }).catch(function () { /* niente scheda se non raggiungibile */ });
  }
  function loadAiUso(box) {   // quante chiamate fa l'AI, quanto va bene, come tratti le proposte
    api('GET', 'api/ai/uso').then(function (u) {
      var c = el('div', 'card'); c.appendChild(el('h2', '', 'Uso dell\'AI (ultimi ' + u.giorni + ' giorni)'));
      var riga = function (k, v) { var p = el('p', 'm'); p.appendChild(el('b', '', k + ': ')); p.appendChild(document.createTextNode(v)); c.appendChild(p); };
      riga('Chiamate a Gemini oggi', String(u.oggi));
      if (u.sospesa) riga('Stato', 'AI sospesa dalle impostazioni'); else if (u.limite) riga('Limite giornaliero', u.oggi + ' di ' + u.limite + ' chiamate');
      if (!u.compiti.length) riga('Compiti', 'nessuna chiamata ancora');
      u.compiti.forEach(function (t) { riga(t.compito, t.richieste + ' richieste · ' + t.dalla_memoria + ' dalla memoria · ' + (t.vuote ? t.vuote + ' senza risultato · ' : '') + t.errori + ' errori' + (t.ms_medi ? ' · ' + (t.ms_medi / 1000).toFixed(1) + ' s' : '')); });
      var nome = { P: 'Prodotti', T: 'Tipi', C: 'Categorie', R: 'Revisione' };
      Object.keys(u.esiti || {}).forEach(function (g) { var e = u.esiti[g], tot = e.approvate + e.corrette + e.rifiutate; if (tot) riga('Proposte · ' + (nome[g] || g), e.approvate + ' approvate · ' + e.corrette + ' corrette · ' + e.rifiutate + ' rifiutate (' + Math.round(100 * e.approvate / tot) + '% giuste al primo colpo)'); });
      Object.keys(u.ultimo_errore || {}).forEach(function (cp) { var e = u.ultimo_errore[cp]; riga('Ultimo errore · ' + cp, e.quando + ' · ' + e.testo); });
      riga('Risposte in memoria', String(u.memoria));
      var b = el('button', 'btn', 'Svuota la memoria'); b.type = 'button'; b.disabled = !u.memoria;
      b.addEventListener('click', function () { b.disabled = true; api('POST', 'api/ai/memoria/svuota').then(function () { toast('Memoria svuotata.'); loadImp(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); b.disabled = false; }); });
      c.appendChild(b);
      var vm = el('button', 'btn', 'Controlla i modelli disponibili'); vm.type = 'button'; vm.style.marginLeft = '8px';
      var esito = el('div', 'm');
      vm.addEventListener('click', function () {
        vm.disabled = true; vm.textContent = 'Provo i modelli…'; esito.textContent = '';
        api('POST', 'api/ai/modelli').then(function (r) {
          if (r.errore) { esito.textContent = 'Non riesco a leggere i modelli: ' + r.errore; return; }
          (r.modelli || []).forEach(function (m) { var p = el('p', 'm'); p.appendChild(el('b', '', m.nome + ': ')); p.appendChild(document.createTextNode(m.ok ? 'risponde (' + (m.ms / 1000).toFixed(1) + ' s) · ricerca Google ' + (m.ricerca ? 'sì' : 'no') : 'non disponibile · ' + m.errore)); esito.appendChild(p); });
          if (!r.ricerca_google) { var q = el('p', 'm'); q.appendChild(el('b', '', 'Ricerca Google: ')); q.appendChild(document.createTextNode('nessun modello la accetta' + (r.errore_ricerca ? ' · ' + r.errore_ricerca : '') + '. Finché è così, punteggi, riciclo e ricerca sul web non possono funzionare.')); esito.appendChild(q); }
          var k = r.consigliati || {}; var p = el('p', 'm'); p.appendChild(el('b', '', 'Consigliati: ')); p.appendChild(document.createTextNode('leggero ' + (k.leggero || '—') + ' · potente ' + (k.potente || '—'))); esito.appendChild(p);
        }).catch(function (e) { esito.textContent = 'Non riuscito: ' + e.message; }).then(function () { vm.disabled = false; vm.textContent = 'Controlla i modelli disponibili'; });
      });
      var rp = el('button', 'btn', 'Prova la ricerca web'); rp.type = 'button'; rp.style.marginTop = '8px';
      rp.addEventListener('click', function () {
        rp.disabled = true; rp.textContent = 'Cerco…'; esito.textContent = '';
        api('POST', 'api/ricerca/prova').then(function (r) {
          var p = el('p', 'm'); p.appendChild(el('b', '', 'Ricerca web (' + r.fonte + '): '));
          p.appendChild(document.createTextNode(r.risultati ? r.risultati + ' risultati · ' + r.primo : 'nessun risultato · ' + r.errore)); esito.appendChild(p);
        }).catch(function (e) { esito.textContent = 'Non riuscito: ' + e.message; }).then(function () { rp.disabled = false; rp.textContent = 'Prova la ricerca web'; });
      });
      c.appendChild(vm); c.appendChild(rp); c.appendChild(esito); box.appendChild(c);
    }).catch(function () { /* niente scheda se non raggiungibile */ });
  }
  function loadRegole(box) {   // regole della casa per l'AI
    api('GET', 'api/regole').then(function (list) {
      var c = el('div', 'card'); c.appendChild(el('h2', '', 'Regole della casa'));
      c.appendChild(el('p', 'm', 'Frasi tue che l\'AI rispetta quando propone categoria e tipo, per esempio «le uova vanno in Frigorifero» o «i detersivi stanno in Cantina».'));
      var ul = el('div', 'regole');
      function disegna(l) {
        ul.textContent = '';
        if (!l.length) ul.appendChild(el('p', 'm', 'Nessuna regola ancora.'));
        l.forEach(function (t) {
          var r = el('div', 'regola'); r.appendChild(el('span', '', t));
          var x = el('button', 'btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Togli la regola');
          x.addEventListener('click', function () { x.disabled = true; api('POST', 'api/regole/elimina', { testo: t }).then(disegna).catch(function (e) { toast('Non riuscito: ' + e.message, true); x.disabled = false; }); });
          r.appendChild(x); ul.appendChild(r);
        });
      }
      disegna(list || []); c.appendChild(ul);
      var inp = el('input'); inp.type = 'text'; inp.maxLength = 200; inp.placeholder = 'Scrivi una regola…';
      var add = el('button', 'btn primary', 'Aggiungi'); add.type = 'button';
      add.addEventListener('click', function () {
        var t = inp.value.trim(); if (!t) return;
        add.disabled = true;
        api('POST', 'api/regole', { testo: t }).then(function (l) { inp.value = ''; disegna(l); toast('Regola aggiunta.'); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); }).then(function () { add.disabled = false; });
      });
      c.appendChild(inp); c.appendChild(add);
      var sug = el('button', 'btn', 'Suggerisci dai miei dati'); sug.type = 'button'; sug.style.marginTop = '8px';
      var lista = el('div', 'sugg');
      sug.addEventListener('click', function () {
        sug.disabled = true; sug.textContent = 'Analizzo i tuoi prodotti…'; lista.textContent = '';
        api('POST', 'api/regole/suggerisci').then(function (cs) {
          if (!cs.length) lista.appendChild(el('p', 'm', 'Niente di nuovo: non vedo abitudini abbastanza chiare (servono almeno 3 prodotti dello stesso tipo, quasi tutti nello stesso posto, oppure due tue correzioni uguali).'));
          cs.forEach(function (x) {
            var r = el('div', 'regola sug1'); var t = el('div', ''); t.appendChild(el('div', '', x.testo));
            t.appendChild(el('div', 'm', x.n + ' su ' + x.tot + ' prodotti · es. ' + x.prodotti.slice(0, 3).join(' · ')));
            r.appendChild(t);
            var ok = el('button', 'btn primary', '✓'), no = el('button', 'btn', '✕'); ok.type = no.type = 'button'; ok.setAttribute('aria-label', 'Aggiungi la regola'); no.setAttribute('aria-label', 'Scarta il suggerimento');
            ok.addEventListener('click', function () { ok.disabled = no.disabled = true; api('POST', 'api/regole', { testo: x.testo, chiave: x.chiave }).then(function (l) { disegna(l); r.remove(); toast('Regola aggiunta.'); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); ok.disabled = no.disabled = false; }); });
            no.addEventListener('click', function () { ok.disabled = no.disabled = true; api('POST', 'api/regole/scarta', { testo: x.testo, chiave: x.chiave }).then(function () { r.remove(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); ok.disabled = no.disabled = false; }); });
            var bt = el('div', 'regola-bt'); bt.appendChild(ok); bt.appendChild(no); r.appendChild(bt); lista.appendChild(r);
          });
        }).catch(function (e) { toast('Non riuscito: ' + e.message, true); }).then(function () { sug.disabled = false; sug.textContent = 'Suggerisci dai miei dati'; });
      });
      c.appendChild(sug); c.appendChild(lista); box.appendChild(c);
    }).catch(function () { /* niente scheda se non raggiungibile */ });
  }
  /* ---- Impostazioni come su iPhone: elenco a gruppi, ogni riga apre la sua schermata (su iPad e Mac: elenco a sinistra, dettaglio a destra) ---- */
  /* ---- impostazioni modificabili: lette e scritte dal server (/api/impostazioni), mostrate con interruttori e scelte ---- */
  var IMPST = null;      // {schema, valori}
  function impCarica(forza) {
    if (IMPST && !forza) return Promise.resolve(IMPST);
    return api('GET', 'api/impostazioni').then(function (r) { IMPST = r; window.impValori = r.valori; applicaImpostazioni(r.valori); return r; }).catch(function () { return IMPST || { schema: [], valori: {} }; });
  }
  function applicaImpostazioni(v) {   // tema e dimensione del testo: attributi sulla pagina (i colori stanno nei CSS)
    var h = document.documentElement; v = v || {};
    h.dataset.tema = v.tema || 'auto'; h.dataset.testo = v.testo || 'normale';
    try { localStorage.setItem('tema', h.dataset.tema); localStorage.setItem('testo', h.dataset.testo); } catch (e) { /* ok */ }
    try { var m = document.querySelector('meta[name=theme-color]'); if (m) { var chiaro = h.dataset.tema === 'chiaro' || (h.dataset.tema === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches); m.setAttribute('content', chiaro ? '#f2f2f7' : '#000000'); } } catch (e) { /* ok */ }
    if (window.impInApplica) { try { window.impInApplica(v); } catch (e) { /* ok */ } }
  }
  function impForm(det, sch, titolo) {   // un riquadro a righe con le impostazioni di quella schermata
    var host = el('div', 'imp-form'); det.appendChild(host);
    impCarica().then(function (r) {
      var voci = (r.schema || []).filter(function (x) { return x.sch === sch; });
      if (!voci.length) return;
      var c = el('div', 'imp-grp imp-set');
      if (titolo) host.appendChild(el('div', 'imp-gt', titolo));
      voci.forEach(function (x, ix) {
        var riga = el('div', 'imp-rowset'), t = el('div', 'imp-rt'), idn = 'imp-n-' + sch + '-' + ix, idd = idn + '-d';
        var rn = el('div', 'imp-rn', x.et); rn.id = idn; t.appendChild(rn); if (x.desc) { var dd = el('div', 'm', x.desc); dd.id = idd; t.appendChild(dd); }
        riga.appendChild(t);
        var salva = function (val, ctrl) {
          var o = {}; o[x.k] = val;
          api('POST', 'api/impostazioni', { valori: o }).then(function (rr) { r.valori = rr.valori; IMPST = r; window.impValori = r.valori; applicaImpostazioni(r.valori); toast('Salvato.'); })
            .catch(function (e) { toast('Non salvato: ' + e.message, true); if (ctrl) ctrl.value = r.valori[x.k]; });
        };
        var v = r.valori[x.k], desc = x.desc ? idd : null;
        if (x.tipo === 'bool') {   // interruttore come su iOS: role=switch, area di tocco 44 x 44
          var sw = el('button', 'imp-sw'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(!!v)); sw.setAttribute('aria-labelledby', idn); if (desc) sw.setAttribute('aria-describedby', desc);
          sw.appendChild(el('span', 'imp-sw-k'));
          var ripristina = { set value(val) { sw.setAttribute('aria-checked', String(!!val)); } };
          sw.addEventListener('click', function () { var nuovo = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', String(nuovo)); if (window.haptic) window.haptic('tic'); salva(nuovo, ripristina); });
          riga.appendChild(sw);
        } else if (x.tipo === 'scelta' && x.opzioni.length <= 4) {   // 2-4 voci: segmentato
          var sg = el('div', 'seg imp-seg'); sg.setAttribute('role', 'group'); sg.setAttribute('aria-labelledby', idn);
          x.opzioni.forEach(function (o) {
            var b = el('button', '', o[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(v === o[0]));
            b.addEventListener('click', function () { Array.prototype.forEach.call(sg.children, function (y) { y.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); salva(o[0], null); });
            sg.appendChild(b);
          });
          riga.className += ' imp-rowwide'; riga.appendChild(sg);
        } else if (x.tipo === 'scelta') {   // piu voci: selezione nativa
          var se = el('select', 'imp-sel'); se.setAttribute('aria-labelledby', idn);
          x.opzioni.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; se.appendChild(op); });
          se.value = v; se.addEventListener('change', function () { salva(se.value, se); });
          riga.appendChild(se);
        } else if (x.tipo === 'numero') {   // stepper con campo numerico
          var stp = el('div', 'imp-step'), inp = el('input', 'imp-in'); inp.type = 'number'; inp.value = v; inp.min = x.min; inp.max = x.max; inp.inputMode = 'numeric'; inp.setAttribute('aria-labelledby', idn);
          var meno = el('button', 'imp-stb', '−'), piu = el('button', 'imp-stb', '+'), tm = 0;
          meno.type = 'button'; piu.type = 'button'; meno.setAttribute('aria-label', 'Diminuisci: ' + x.et); piu.setAttribute('aria-label', 'Aumenta: ' + x.et);
          var limiti = function () { var n = parseFloat(inp.value); meno.disabled = isFinite(n) && n <= x.min; piu.disabled = isFinite(n) && n >= x.max; };
          var passo = function (d) { var n = parseFloat(inp.value); if (!isFinite(n)) n = x.min; inp.value = Math.min(x.max, Math.max(x.min, n + d)); limiti(); if (window.haptic) window.haptic('tic'); clearTimeout(tm); tm = setTimeout(function () { salva(inp.value, inp); }, 600); };
          meno.addEventListener('click', function () { passo(-1); }); piu.addEventListener('click', function () { passo(1); });
          inp.addEventListener('change', function () { var n = parseFloat(inp.value); if (isFinite(n)) inp.value = Math.min(x.max, Math.max(x.min, n)); clearTimeout(tm); limiti(); salva(inp.value, inp); });
          limiti(); stp.appendChild(meno); stp.appendChild(inp); stp.appendChild(piu); riga.appendChild(stp);
        } else {
          var tx = el('input', 'imp-in'); tx.type = x.tipo === 'ora' ? 'time' : 'text'; tx.value = v; tx.setAttribute('aria-labelledby', idn);
          tx.addEventListener('change', function () { salva(tx.value, tx); });
          riga.appendChild(tx);
        }
        c.appendChild(riga);
      });
      host.appendChild(c);
    });
  }
  window.IMP_EXTRA = window.IMP_EXTRA || {};   // moduli aggiuntivi: IMP_EXTRA[id] = function (dettaglio, ctx) { ... }
  var impVista = '';
  function cardArricchimento(box, s) {
    var c = el('div', 'card'); c.appendChild(el('h2', '', 'Arricchimento dati'));
    c.appendChild(el('p', 'm', 'Cerca online i dati mancanti dei prodotti (nome, marca, immagine, dettagli) e traduce i testi in italiano. È lo stesso lavoro del passaggio notturno.'));
    var r = s.rapporto || {};
    var righe = [['Ultimo giro', s.ultimo || 'mai'], ['Stato', s.in_corso ? 'in corso…' : 'fermo'], ['Notturno', s.attivo ? 'acceso' : 'spento']];
    if (r.cercati !== undefined) righe.push(['Ultimo esito', r.cercati + ' cercati · ' + r.completati + ' completati · ' + r.non_trovati + ' non trovati · ' + r.campi_scritti + ' campi scritti · ' + r.tradotti + ' tradotti']);
    righe.forEach(function (x) { var p = el('p', 'm'); p.appendChild(el('b', '', x[0] + ': ')); p.appendChild(document.createTextNode(x[1])); c.appendChild(p); });
    var b = el('button', 'btn primary', s.in_corso ? 'In corso…' : 'Avvia ora'); b.type = 'button'; b.disabled = !!s.in_corso || !!s.sola_lettura;
    if (s.sola_lettura) c.appendChild(el('p', 'm', 'Sola lettura attiva: spegnila nelle opzioni dell\'app per scrivere sul foglio.'));
    b.addEventListener('click', function () {
      b.disabled = true;
      api('POST', 'api/arricchimento/avvia').then(function () { toast('Arricchimento avviato.'); setTimeout(loadImp, 1500); })
        .catch(function (e) { toast('Non avviato: ' + e.message, true); b.disabled = false; });
    });
    c.appendChild(b); box.appendChild(c);
  }
  function cardOff(box, o) {
    var c = el('div', 'card'); c.appendChild(el('h2', '', 'Open Food Facts'));
    c.appendChild(el('p', 'm', 'I prodotti che non sono su Open Food Facts (e sui siti gemelli per animali e prodotti per la casa) si completano e si inviano dalla scheda «Condividi».'));
    [['Account', o && o.configurato ? 'collegato' : 'mancano utente e password (opzioni off_utente, off_password)'], ['Inviati finora', String(o ? o.inviati : 0)], ['Non più proposti', String(o ? o.ignorati : 0)], ['Rimandati', String(o ? (o.rimandati || 0) : 0)]]
      .forEach(function (x) { var p = el('p', 'm'); p.appendChild(el('b', '', x[0] + ': ')); p.appendChild(document.createTextNode(x[1])); c.appendChild(p); });
    var b = el('button', 'btn primary', 'Apri Condividi'); b.type = 'button'; b.addEventListener('click', function () { show('off'); });
    var n = el('button', 'btn', 'Vedi quelli messi da parte'); n.type = 'button'; n.style.marginTop = '8px'; n.addEventListener('click', function () { OFF_NASC = true; show('off'); });
    c.appendChild(b); c.appendChild(n); box.appendChild(c);
  }
  var ICO = {
    arr: ['#30d158', '<path d="M21 12a9 9 0 11-3-6.7"/><path d="M21 4v5h-5"/>'],
    rev: ['#5e5ce6', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5L16 9.5"/>'],
    reg: ['#ff9f0a', '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'],
    avv: ['#ff453a', '<path d="M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 004 0"/>'],
    off: ['#0a84ff', '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>'],
    asp: ['#64d2ff', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>'],
    fog: ['#ac8e68', '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 4v16"/>'],
    mov: ['#ff9500', '<path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="4"/>'],
    sic: ['#8e8e93', '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'],
    inst: ['#30d158', '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 8v6M9 11l3 3 3-3"/>'],
    cod: ['#ff2d55', '<path d="M4 5v14M8 5v14M12 5v14M15 5v14M19 5v14"/>'],
    cop: ['#32ade6', '<path d="M12 4v10M8 10l4 4 4-4"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3"/>'],
    ai: ['#bf5af2', '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>']
  };
  function impMedia() { return !!(window.matchMedia && matchMedia('(min-width:744px) and (min-height:600px)').matches); }
  function impLargo() {   // elenco + dettaglio affiancati solo se c'e posto davvero (con il testo grande, o con la barra laterale su iPad in verticale, no)
    if (!impMedia()) return false; var m = document.querySelector('main'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
    return !m || (m.clientWidth - 56) >= 36 * rem;
  }
  function impTitolo() { var t = TABS.filter(function (x) { return x[0] === 'imp'; })[0]; return t ? t[2] : 'Impostazioni'; }
  function impAnim(nodo, dir) { try { if (nodo && nodo.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) nodo.animate([{ transform: 'translate3d(' + (dir * 36) + 'px,0,0)', opacity: 0 }, { transform: 'translate3d(0,0,0)', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) { /* ok */ } if (window.haptic) window.haptic('tic'); }
  function loadImp(anima) {
    var box = $('imp'); clearTimeout(impTimer);
    var sicuro = function (path) { return api('GET', path).catch(function () { return null; }); };
    Promise.all([sicuro('api/arricchimento'), sicuro('api/revisione'), sicuro('api/avvisi'), sicuro('api/regole'), sicuro('api/ai/uso'), sicuro('api/off')]).then(function (r) {
      var arr = r[0], rev = r[1], avv = r[2], reg = r[3], uso = r[4], off = r[5];
      if (!arr) { box.textContent = 'Non riesco a leggere lo stato.'; return; }
      var largo = impLargo(); if (largo && !impVista) impVista = 'arr';
      var oggiDM = (function () { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); })();
      var SCHERMATE = {
        arr: { nome: 'Arricchimento dati', somm: arr.in_corso ? 'In corso…' : (arr.attivo ? 'Acceso' : 'Spento'), build: function (d) { cardArricchimento(d, arr); } },
        rev: { nome: 'Revisione a tappeto', somm: rev ? (rev.in_corso ? 'In corso…' : (rev.dovuta ? 'Da fare' : 'A posto')) : '', build: loadRev },
        reg: { nome: 'Regole della casa', somm: reg ? String(reg.length) : '', build: loadRegole },
        avv: { nome: 'Avviso scadenze', somm: avv ? (avv.servizio ? avv.ora : 'Non impostato') : '', build: loadAvvisi },
        off: { nome: 'Open Food Facts', somm: off ? (off.configurato ? 'Collegato' : 'Account mancante') : '', build: function (d) { cardOff(d, off); } },
        asp: { nome: 'Aspetto e vibrazione', somm: window.hapticAttivo ? (window.hapticAttivo() ? 'Vibrazione attiva' : 'Vibrazione spenta') : '', build: function (d) { if (window.cardAspetto) window.cardAspetto(d); } },
        fog: { nome: 'Riordino del foglio', somm: '', build: loadFoglio },
        ai: { nome: 'Uso dell\'AI', somm: uso ? (IMPST && IMPST.valori.ai_sospesa ? 'Sospesa' : uso.oggi + ' oggi') : '', build: loadAiUso },
        mov: { nome: 'Movimento ed elenchi', somm: '', build: function () { /* solo impostazioni */ } },
        sic: { nome: 'Accessi e sicurezza', somm: IMPST && IMPST.valori.sola_lettura_forza ? 'Sola lettura' : '', build: function () { /* contenuto dal modulo accessi */ } },
        inst: { nome: 'Installa sulla Home', somm: ((window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)) ? 'Installata' : ''), build: function () { /* contenuto dal modulo codici */ } },
        cod: { nome: 'I miei codici', somm: '', build: function () { /* contenuto dal modulo codici */ } },
        cop: { nome: 'Copia ed esporta', somm: '', build: function () { /* contenuto dal modulo copia */ } }
      };
      var GRUPPI = [['Automatico', ['arr', 'rev']], ['La mia casa', ['reg', 'avv']], ['Condivisione', ['off']], ['App', ['inst', 'mov', 'cod', 'asp']], ['Manutenzione', ['fog', 'cop']], ['Diagnostica', ['ai', 'sic']]];
      box.textContent = '';
      var split = el('div', 'imp-split' + (impVista ? ' dettaglio' : '') + (!largo && impMedia() ? ' stretto' : '')), lista = el('div', 'imp-list'), det = el('div', 'imp-det');
      // stato in breve
      var guasti = uso ? Object.keys(uso.ultimo_errore || {}).filter(function (k) { return String(uso.ultimo_errore[k].quando || '').indexOf(oggiDM) === 0; }) : [];
      var sc = el('div', 'imp-stato ' + (guasti.length ? 'att' : 'ok'));
      sc.appendChild(el('b', '', guasti.length ? 'Attenzione' : 'Tutto a posto'));
      sc.appendChild(el('div', 'm', guasti.length ? 'Oggi l\'AI ha avuto problemi: ' + guasti.join(', ') + '. Apri «Uso dell\'AI» per i dettagli.' : 'Ultimo giro notturno: ' + (arr.ultimo || 'mai') + (st.ro ? ' · sola lettura attiva' : '')));
      [['bozze', 'Da fare', function () { var n = nDaFare(); return n ? n + (n === 1 ? ' cosa aspetta una tua decisione' : ' cose aspettano una tua decisione') : 'Niente in attesa'; }],
       ['off', 'Condividi su Open Food Facts', function () { var n = nOff(); return n ? n + (n === 1 ? ' prodotto pronto da condividere' : ' prodotti pronti da condividere') : 'Niente da condividere'; }]].forEach(function (r) {
        var go = el('button', 'imp-go'); go.type = 'button'; go.appendChild(el('b', '', r[1])); go.appendChild(el('span', '', r[2]()));
        var nn = r[0] === 'bozze' ? nDaFare() : nOff(); if (nn) { var pl = el('i', 'bdg bdg-riga', String(nn > 99 ? '99+' : nn)); pl.setAttribute('aria-hidden', 'true'); go.appendChild(pl); }
        go.addEventListener('click', function () { show(r[0]); }); lista.appendChild(go);
      });
      var vai = el('button', 'imp-go'); vai.type = 'button'; vai.appendChild(el('b', '', 'Apri l\'inventario')); vai.appendChild(el('span', '', 'Controlla tutto quello che hai e correggi con + e −'));
      vai.addEventListener('click', function () { show('ctrl'); }); lista.appendChild(vai);
      lista.appendChild(sc);
      var righe = {};
      GRUPPI.forEach(function (g) {
        var gt = el('div', 'imp-gt', g[0]); gt.setAttribute('role', 'heading'); gt.setAttribute('aria-level', '2'); lista.appendChild(gt);
        var gr = el('div', 'imp-grp');
        g[1].forEach(function (id) {
          var S = SCHERMATE[id], ic = ICO[id];
          var b = el('button', 'imp-row'); b.type = 'button'; b.setAttribute('aria-current', String(impVista === id));
          var sp = el('span', 'imp-ico'); sp.style.background = ic[0]; sp.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic[1] + '</svg>';
          b.appendChild(sp); b.appendChild(el('span', 'imp-t', S.nome)); if (S.somm) b.appendChild(el('span', 'imp-s', S.somm)); var ch = el('span', 'imp-ch', '›'); ch.setAttribute('aria-hidden', 'true'); b.appendChild(ch);
          b.addEventListener('click', function () { impVista = id; loadImp(true); });
          gr.appendChild(b); righe[id] = b;
        });
        lista.appendChild(gr);
      });
      split.appendChild(lista); split.appendChild(det); box.appendChild(split);
      var tit = impTitolo();
      if (impVista && SCHERMATE[impVista]) {
        var V = SCHERMATE[impVista];
        var back = el('button', 'imp-back'); back.type = 'button'; back.innerHTML = '<svg width="12" height="20" viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>'; back.appendChild(el('span', '', tit)); back.addEventListener('click', function () { impVista = ''; loadImp('indietro'); });
        det.appendChild(back); V.build(det);
        if (window.IMP_EXTRA[impVista]) { try { window.IMP_EXTRA[impVista](det, { st: st, api: api, el: el, toast: toast, note: note }); } catch (e) { /* ok */ } }
        impForm(det, impVista);
        if (!largo) $('title').textContent = V.nome;
        if (anima === true && !largo) impAnim(det, 1);
      } else {
        impVista = ''; $('title').textContent = tit;
        if (anima === 'indietro' && !largo) impAnim(lista, -1);
      }
      if (largo && impVista) $('title').textContent = tit;
      if (arr.in_corso && st.tab === 'imp') impTimer = setTimeout(loadImp, 6000);
    });
  }
  function loadRev(box) {
    api('GET', 'api/revisione').then(function (s) {
      var c = el('div', 'card'); c.appendChild(el('h2', '', 'Revisione a tappeto'));
      c.appendChild(el('p', 'm', 'Controlla prodotti, tipi, scorte, categorie, giacenze e codici e mette le correzioni in «Da fare». Parte da sola ogni sei mesi e non scrive niente finché non approvi.'));
      [['Ultima revisione', s.ultima || 'mai fatta'], ['Stato', s.in_corso ? 'in corso…' : (s.dovuta ? 'da fare' : 'a posto')], ['Voci aperte', String(s.aperte || 0)]].concat(s.riepilogo ? [['Esito', s.riepilogo]] : [])
        .forEach(function (x) { var p = el('p', 'm'); p.appendChild(el('b', '', x[0] + ': ')); p.appendChild(document.createTextNode(x[1])); c.appendChild(p); });
      var b = el('button', 'btn primary', s.in_corso ? 'In corso…' : 'Avvia la revisione'); b.type = 'button'; b.disabled = !!s.in_corso;
      b.addEventListener('click', function () {
        b.disabled = true;
        api('POST', 'api/revisione/avvia').then(function () { toast('Revisione avviata: le voci arrivano in «Da fare».'); azzeraCache(); setTimeout(function () { aggiornaConteggi(true); loadImp(); }, 4000); })
          .catch(function (e) { toast('Non avviata: ' + e.message, true); b.disabled = false; });
      });
      c.appendChild(b); box.appendChild(c);
      if (s.in_corso && st.tab === 'imp') impTimer = setTimeout(loadImp, 6000);
    }).catch(function () { /* resta senza la scheda */ });
  }
  impCarica();
  function show(tab) {
    var prima = st.tab; st.tab = tab; if (prima === 'ctrl' && tab !== 'ctrl') ctrlSalvaTutto();
    if (SECONDARIE.indexOf(tab) >= 0 && SECONDARIE.indexOf(prima) < 0) st.da = prima;   // da dove si e arrivati, per il pulsante Indietro
    if (['ctrl', 'bozze', 'off'].indexOf(tab) >= 0 && prima === 'imp') st.da = 'imp';
    var bk = $('back'); if (bk) { var sec = ['ctrl', 'bozze', 'off'].indexOf(tab) >= 0; bk.hidden = !sec; if (sec) { var dest = (st.da && st.da !== tab) ? st.da : 'imp'; bk.dataset.dest = dest; var tt = TABS.filter(function (x) { return x[0] === dest; })[0]; $('back-t').textContent = tt ? tt[1] : 'Indietro'; bk.setAttribute('aria-label', 'Indietro, ' + (tt ? tt[2] : '')); } }
    if (tab === 'imp' && prima !== 'imp' && !impLargo()) impVista = '';   // dal telefono si riparte sempre dall'elenco
    TABS.forEach(function (t) {
      $('v-' + t[0]).hidden = t[0] !== tab;
      if (t[0] === tab) $('title').textContent = t[2];
    });
    Array.prototype.forEach.call($('nav').children, function (b) { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var ib = $('imp-btn'); if (ib) { if (tab === 'imp') ib.setAttribute('aria-current', 'page'); else ib.removeAttribute('aria-current'); }
    if (tab !== 'bozze') $('sub').textContent = '';
    applicaNav(); aggiornaConteggi();
    navInd(0, true);
    if (tab === 'stock' || tab === 'prod') hintSwipe('v-' + tab);
    if (tab !== 'mov') stopScan();
    if (tab === 'stock') loadStock();
    if (tab === 'ctrl') loadCtrl();
    if (tab === 'prod') loadProd();
    if (tab === 'imp') loadImp();
    if (tab === 'spesa') loadSpesa();
    if (tab === 'bozze') { loadScad(); loadBozze(); loadAppr(); loadOffConf(); }
    if (tab === 'off') loadOff();
    if (tab === 'mov') $('bc').focus();
    setStk(); fabAggiorna();
  }

  /* ---------- form +/- ---------- */
  /* Controllo segmentato accessibile (gruppo di scelta singola): role=radio + aria-checked, un solo punto di tabulazione, frecce per spostarsi. */
  function radioGruppo(box, selezionato, sceglie) {
    var bs = Array.prototype.slice.call(box.children), sel = selezionato >= 0 ? selezionato : 0;
    bs.forEach(function (b, i) {
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === selezionato)); b.tabIndex = i === sel ? 0 : -1;
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault(); sceglie((i + d + bs.length) % bs.length, true);
      });
    });
  }
  function buildSeg(id, items, key, fuoco) {
    var box = $(id); box.textContent = ''; var sel = -1;
    items.forEach(function (it, i) {
      var lab = Array.isArray(it) ? it[0] : it;
      var b = el('button', '', lab); b.type = 'button';
      if (st[key] === lab) sel = i;
      b.addEventListener('click', function () { st[key] = lab; buildSeg(id, items, key, true); if (key === 'tipo') renderRiga(); });
      box.appendChild(b);
    });
    radioGruppo(box, sel, function (i, f) { var it = items[i]; st[key] = Array.isArray(it) ? it[0] : it; buildSeg(id, items, key, f); if (key === 'tipo') renderRiga(); });
    if (fuoco && box.children[sel < 0 ? 0 : sel]) box.children[sel < 0 ? 0 : sel].focus();
  }
  function setQta(n) { st.qta = Math.max(1, n); $('qv').value = st.qta; $('qv').textContent = st.qta; if ($('qm')) { $('qm').disabled = st.qta <= 1; } }
  function setKnown(k) {
    st.known = k; st.fotoDb = null; st.fotoRetro = null;
    $('foto').hidden = k !== false;
    $('pr').readOnly = k === true;
    if (k !== false) { st.fotoBlob = null; $('prev').hidden = true; $('file').value = ''; $('prevr').hidden = true; $('fileretro').value = ''; aggiornaFotoBtn(); }
  }
  function aggiornaFotoBtn() { $('t-fronte').textContent = st.fotoBlob ? 'Fronte ✓ cambia' : 'Foto fronte'; $('t-retro').textContent = st.fotoRetro ? 'Retro ✓ cambia' : 'Foto retro'; }
  var lookupSeq = 0;
  function lookup() {
    var bc = $('bc').value.trim();
    if (/^pers/i.test(bc)) { bc = bc.toUpperCase(); $('bc').value = bc; }
    if (!/^\d{6,24}$/.test(bc) && !isPers(bc)) { hideProp(); setKnown(null); note($('hint'), bc ? 'Il codice deve avere solo cifre (6-24) oppure essere un mio codice PERS + 9 cifre.' : '', bc ? 'warn' : ''); return Promise.resolve(); }
    var my = ++lookupSeq; hideProp();
    note($('hint'), 'Cerco il prodotto…');
    return api('GET', 'api/prodotto/' + encodeURIComponent(bc)).then(function (r) {
      if (my !== lookupSeq) return;
      if (r && r.found) {
        setKnown(true); $('pr').value = r.prodotto || '';
        note($('cat'), [r.categoria, r.sottocategoria].filter(Boolean).join(' › '));
        note($('hint'), 'Prodotto noto: il movimento viene salvato subito.', 'ok');
        loadGiac(bc);
      } else {
        setKnown(false); note($('cat'), ''); st.giac = []; renderRiga(); hideProp();
        if (isPers(bc)) { cercaManuale(bc, my); return; }   // mio codice: nessuna ricerca online
        note($('hint'), 'Codice nuovo: cerco…', '');
        cercaNuovo(bc, my);
      }
    }).catch(function (e) { if (my === lookupSeq) { setKnown(null); note($('hint'), 'Ricerca non riuscita.', 'warn'); } });
  }
  /* ---------- codice nuovo: proposta dai database ---------- */
  var NOTA_NUOVO = 'Scatta fronte e retro: l\'AI compila il prodotto.';
  function hideProp() { $('prop').hidden = true; $('prop').textContent = ''; st.prop = null; $('save').hidden = false; }
  function cercaManuale(bc, my) {   // codice personale non ancora nel catalogo: scheda compilata a mano, foto non obbligatoria
    var cats = st.cats ? Promise.resolve() : api('GET', 'api/categorie').then(function (c) { st.cats = c || []; }).catch(function () { st.cats = []; });
    var tipi = st.tipi ? Promise.resolve() : api('GET', 'api/tipi').then(function (t) { st.tipi = t || []; }).catch(function () { st.tipi = []; });
    var nomi = api('GET', 'api/codici').then(function (l) { var v = (l || []).filter(function (x) { return x.codice === bc; })[0]; return v ? v.nome : ''; }).catch(function () { return ''; });
    Promise.all([cats, tipi, nomi]).then(function (x) {
      if (my !== lookupSeq) return;
      showProp(bc, { nome: x[2] || '', fonte: 'Manuale', manuale: true });
      note($('hint'), 'Codice personale: compila la scheda a mano (nessuna ricerca online, la foto non serve).', 'warn');
    });
  }
  function cercaNuovo(bc, my) {
    var cats = st.cats ? Promise.resolve() : api('GET', 'api/categorie').then(function (c) { st.cats = c || []; }).catch(function () { st.cats = []; });
    var tipi = st.tipi ? Promise.resolve() : api('GET', 'api/tipi').then(function (t) { st.tipi = t || []; }).catch(function () { st.tipi = []; });
    Promise.all([cats, tipi]).then(function () { return api('GET', 'api/cerca/' + bc); }).then(function (r) {
      if (my !== lookupSeq) return;
      if (r && r.found && !String(r.nome || '').trim()) {   // codice noto al database ma senza nome: foto del database all'AI, oppure foto scattata
        if (r.immagine) { st.fotoDb = r.immagine; note($('hint'), 'Trovato su ' + r.fonte + ' senza nome: uso la sua foto. Puoi salvare o scattare la tua.', 'ok'); }
        else note($('hint'), 'Trovato su ' + r.fonte + ' senza nome. ' + NOTA_NUOVO, 'warn');
      }
      else if (r && r.found) { st.prop = r; showProp(bc, r); note($('hint'), 'Trovato su ' + r.fonte + ': controlla e conferma.', 'ok'); }
      else note($('hint'), 'Codice nuovo, non trovato. ' + NOTA_NUOVO, 'warn');
    }).catch(function () { if (my === lookupSeq) note($('hint'), 'Ricerca non riuscita. ' + NOTA_NUOVO, 'warn'); });
  }
  function showProp(bc, r) {
    var box = $('prop'); box.textContent = ''; box.hidden = false; $('foto').hidden = true; $('save').hidden = true;
    box.appendChild(el('h3', '', r.manuale ? 'Scheda del mio codice' : 'Proposta dai database'));
    var ph = el('div', 'ph'), th = el('div', 'th'), tt = el('div', '');
    if (r.immagine) thumb(th, r.immagine);
    ph.appendChild(th); tt.appendChild(el('div', 'm', [r.marca, r.confezione].filter(Boolean).join(' · ') || 'Marca e confezione non indicate')); ph.appendChild(tt); box.appendChild(ph);
    var nome = el('input'); nome.type = 'text'; nome.value = r.nome || ''; nome.setAttribute('aria-label', 'Nome del prodotto'); box.appendChild(nome);
    var cat = el('select'); cat.setAttribute('aria-label', 'Categoria'); var sot = el('select'); sot.setAttribute('aria-label', 'Sottocategoria');
    var ainote = el('div', 'note', ''); box.appendChild(ainote);
    var o0 = el('option', '', 'Scegli la categoria'); o0.value = ''; cat.appendChild(o0);
    (st.cats || []).forEach(function (c) { var o = el('option', '', c.categoria); o.value = c.categoria; cat.appendChild(o); });
    function fillSot() { sot.textContent = ''; var c = (st.cats || []).filter(function (x) { return x.categoria === cat.value; })[0]; var o = el('option', '', cat.value ? 'Scegli la sottocategoria' : 'Scegli prima la categoria'); o.value = ''; sot.appendChild(o); ((c && c.sottocategorie) || []).forEach(function (s) { var p = el('option', '', s); p.value = s; sot.appendChild(p); }); }
    cat.addEventListener('change', fillSot); fillSot(); box.appendChild(cat); box.appendChild(sot);
    var tipo = el('input'); tipo.type = 'text'; tipo.placeholder = 'Tipo (facoltativo)'; tipo.setAttribute('list', 'tipi-dl'); tipo.setAttribute('aria-label', 'Tipo');
    var dl = $('tipi-dl') || el('datalist'); dl.id = 'tipi-dl'; dl.textContent = ''; (st.tipi || []).forEach(function (x) { var o = el('option'); o.value = x; dl.appendChild(o); }); box.appendChild(dl); box.appendChild(tipo);
    var ingr = null, note2 = null;
    if (r.manuale) {   // mio prodotto: tutte le informazioni che hai, subito
      ingr = document.createElement('textarea'); ingr.rows = 3; ingr.placeholder = 'Ingredienti (facoltativo)'; ingr.setAttribute('aria-label', 'Ingredienti'); box.appendChild(ingr);
      note2 = document.createElement('textarea'); note2.rows = 2; note2.placeholder = 'Note: data di preparazione, ricetta, conservazione… (facoltativo)'; note2.setAttribute('aria-label', 'Note'); box.appendChild(note2);
    }
    var toccato = false; [cat, sot, tipo].forEach(function (x) { x.addEventListener('input', function () { toccato = true; }); x.addEventListener('change', function () { toccato = true; }); });
    function suggerisciAI() {   // suggerimento AI: riempie i menu, l'utente rivede e corregge prima di salvare
      if (r.manuale && !nome.value.trim()) { toast('Scrivi prima il nome.', true); nome.focus(); return; }
      note(ainote, 'L\'AI sta suggerendo categoria e tipo…');
      api('POST', 'api/suggerisci', { nome: r.nome || '', marca: r.marca || '', confezione: r.confezione || '' }).then(function (a) {
        if ($('bc').value.trim() !== bc || box.hidden) return;
        if (!a || !a.ai) { note(ainote, a && a.motivo === 'chiave' ? 'Suggerimento AI spento: manca la chiave Gemini nelle opzioni dell\'app. Scegli tu categoria e tipo.' : 'L\'AI non ha risposto' + (a && a.dettaglio ? ' (' + a.dettaglio + ')' : '') + ': scegli tu categoria e tipo.', 'warn'); return; }
        if (toccato) { note(ainote, ''); return; }   // l'utente ha gia scelto qualcosa: non si sovrascrive
        if (a.categoria) { cat.value = a.categoria; fillSot(); if (a.sottocategoria) sot.value = a.sottocategoria; }
        if (a.tipo) tipo.value = a.tipo;
        note(ainote, 'Suggerito dall\'AI: controlla e correggi se serve.' + (a.tipo_nuovo ? ' Il tipo «' + a.tipo + '» è nuovo: finirà in Da fare per la scorta minima.' : ''), 'ok');
      }).catch(function (e) { note(ainote, 'Suggerimento AI non disponibile (' + e.message + '): scegli tu categoria e tipo.', 'warn'); });
    }
    if (r.manuale) {   // mio codice: l'AI solo dopo, a richiesta, quando il nome c'e gia
      var ba = el('button', 'btn ghost', 'Suggerisci categoria e tipo con l\'AI'); ba.type = 'button'; ba.addEventListener('click', function () { suggerisciAI(); }); box.appendChild(ba);
    } else suggerisciAI();
    box.appendChild(el('div', 'm', 'Il prodotto viene creato e caricato con la quantità e la posizione scelte qui sotto.'));
    var ok = el('button', 'btn primary', 'Conferma e salva'); ok.type = 'button'; box.appendChild(ok);
    var alt = el('button', 'alt', 'Non è questo prodotto: usa la foto'); alt.type = 'button'; if (!r.manuale) box.appendChild(alt);
    if (st.ro) box.appendChild(el('div', 'note warn', 'L\'app è in sola lettura: il salvataggio è disattivato.'));
    alt.addEventListener('click', function () { hideProp(); setKnown(false); note($('hint'), NOTA_NUOVO, 'warn'); });
    ok.addEventListener('click', function () {
      if (!nome.value.trim()) { toast('Il nome è obbligatorio.', true); nome.focus(); return; }
      if (!cat.value || !sot.value) { toast('Scegli categoria e sottocategoria.', true); return; }
      ok.disabled = true;
      api('POST', 'api/prodotto', { barcode: bc, nome: nome.value.trim(), marca: r.marca, confezione: r.confezione, immagine: r.immagine, categoria: cat.value, sottocategoria: sot.value, tipo: tipo.value.trim(), composizione: ingr && ingr.value.trim() ? '🧪 Ingredienti: ' + ingr.value.trim() : r.composizione, dettagli: note2 && note2.value.trim() ? note2.value.trim() : undefined, nutrizione: r.nutrizione, punteggi: r.punteggi, fonte: r.fonte, location: st.luogo, quantita: st.qta, scadenza: $('scad').value || '' })
        .then(function () { toast('Prodotto creato e movimento salvato.'); st.prod = null; st.stock = []; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } hideProp(); resetForm(); })
        .catch(function (e) { toast('Non salvato: ' + e.message, true); ok.disabled = false; });
    });
  }
  function altroLuogo(l) { return LUOGHI.filter(function (x) { return x !== l; })[0]; }
  function loadGiac(bc) {   // giacenze del prodotto: servono per Scarico, Sposta e Cambia categoria
    var fine = function (g, err) {
      if ($('bc').value.trim() !== bc) return;
      st.giac = g.filter(function (x) { return x.qta > 0; }); st.riga = 0;
      if (st.pre) { st.giac.forEach(function (x, i) { if (x.luogo === st.pre.luogo && (x.categoria || '') === st.pre.categoria) st.riga = i; }); st.pre = null; }
      st.errGiac = err || ''; renderRiga();
    };
    var daStock = function (err) {   // rete di sicurezza: se la scheda non risponde, la giacenza si legge dall'elenco Stock
      return api('GET', 'api/stock').then(function (r) {
        var righe = (r && r.items) || r || [];
        fine(righe.filter(function (x) { return String(x.barcode) === String(bc.replace(/^0+/, "")); }), err);
      }).catch(function (e2) { fine([], (err || '') + ' ' + e2.message); });
    };
    api('GET', 'api/scheda/' + bc).then(function (p) {
      if (p.giacenze && p.giacenze.length) fine(p.giacenze); else return daStock('');
    }).catch(function (e) { return daStock(e.message); });
    if (!st.cats) api('GET', 'api/categorie').then(function (c) { st.cats = c || []; renderRiga(); }).catch(function () { st.cats = []; });
  }
  function renderRiga() {
    var need = st.tipo !== 'Carico', box = $('riga'), g = st.giac[st.riga];
    $('f-scad').hidden = need; $('f-luogo').hidden = need; $('f-riga').hidden = !need || st.known !== true; $('f-catnew').hidden = !(need && st.known === true && st.tipo === 'Cambia categoria' && g);
    if (!need || st.known !== true) return;
    box.textContent = '';
    st.giac.forEach(function (x, i) {
      var b = el('button', '', ''); b.type = 'button';
      b.appendChild(el('span', '', [x.luogo, x.categoria].filter(Boolean).join(' · '))); b.appendChild(el('b', '', x.qta + ' pz'));
      b.addEventListener('click', function () { st.riga = i; renderRiga(); box.children[i].focus(); }); box.appendChild(b);
    });
    radioGruppo(box, st.riga, function (i) { st.riga = i; renderRiga(); box.children[i].focus(); });
    var n = $('rnote');
    if (!g) { note(n, st.errGiac ? 'Non riesco a leggere la giacenza (' + st.errGiac.trim() + ').' : 'Nessuna giacenza da movimentare per questo prodotto.', 'warn'); return; }
    if (st.tipo === 'Sposta') note(n, 'Sposto da ' + g.luogo + ' a ' + altroLuogo(g.luogo) + '.', '');
    else if (st.tipo === 'Cambia categoria') note(n, '', '');
    else note(n, '', '');
    if (st.tipo === 'Cambia categoria') {
      var sel = $('catnew'), prima = sel.value; sel.textContent = '';
      (st.cats || []).map(function (c) { return c.categoria; }).filter(function (c) { return c !== g.categoria; }).forEach(function (c) { var o = el('option', '', c); o.value = c; sel.appendChild(o); });
      if (prima) sel.value = prima;
    }
  }
  function resetForm() {
    hideProp(); st.giac = []; st.riga = 0; renderRiga();
    $('bc').value = ''; $('pr').value = ''; $('scad').value = ''; $('scad-nota').textContent = ''; setKnown(null); setQta(qtaPredefinita());
    note($('hint'), ''); note($('cat'), ''); $('bc').focus();
  }
  function resizeImage(file) {
    return new Promise(function (res) {
      try {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () {
          var s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) { URL.revokeObjectURL(url); res(b || file); }, 'image/jpeg', 0.82);
        };
        img.onerror = function () { URL.revokeObjectURL(url); res(file); };
        img.src = url;
      } catch (e) { res(file); }
    });
  }
  function save(ev) {
    ev.preventDefault();
    var bc = $('bc').value.trim();
    if (!/^\d{6,24}$/.test(bc) && !isPers(bc)) { toast('Inserisci un barcode valido.', true); $('bc').focus(); return; }
    var btn = $('save'); btn.disabled = true;
    var go = st.known === null ? lookup() : Promise.resolve();
    go.then(function () {
      if (CODA && CODA.senzaRete() && st.known !== true) { toast('Senza rete: il movimento si può fare solo per un prodotto già noto.', true); throw new Error('stop'); }
      if (st.known === false && !st.fotoBlob && !st.fotoDb) { toast('Per un codice nuovo serve la foto del fronte.', true); throw new Error('stop'); }
      if (st.known === false && !st.fotoBlob && st.fotoDb) return api('POST', 'api/foto_url', { barcode: bc, url: st.fotoDb }).then(function () { return 'AI'; });
      return st.known === false ? api('POST', 'api/foto', undefined, undefined, (function () { var fd = new FormData(); fd.append('barcode', bc); fd.append('file', st.fotoBlob, 'foto.jpg'); if (st.fotoRetro) fd.append('retro', st.fotoRetro, 'retro.jpg'); return fd; })()).then(function (r) { return String(r.url || 'AI'); }) : '';
    }).then(function (foto) {
      var tipoVal = TIPI.filter(function (t) { return t[0] === st.tipo; })[0][1];
      var body = { barcode: bc, tipo: tipoVal, location: st.luogo, quantita: st.qta, prodotto: $('pr').value.trim(), foto: foto || undefined };
      if (st.tipo === 'Carico' && $('scad').value) body.scadenza = $('scad').value;
      if (st.tipo !== 'Carico') {
        var g = st.giac[st.riga];
        if (st.known !== true || !g) { toast('Serve un prodotto noto con giacenza.', true); throw new Error('stop'); }
        body.location = g.luogo; body.categoria = g.categoria;
        if (st.tipo === 'Sposta') body.destinazione = altroLuogo(g.luogo);
        if (st.tipo === 'Cambia categoria') { body.categoria_new = $('catnew').value; if (!body.categoria_new) { toast('Scegli la nuova categoria.', true); throw new Error('stop'); } }
      }
      return api('POST', 'api/movimento', body);
    }).then(function (r) { toast(r && r.in_coda ? MSG_CODA : 'Movimento salvato.'); vibra('ok'); resetForm(); })
      .catch(function (e) { if (e.message !== 'stop') toast('Non salvato: ' + e.message, true); })
      .then(function () { btn.disabled = false; });
  }

  /* ---------- scanner ---------- */
  var stream = null, scanTimer = null, detector = null, zx = null;
  var ZX_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
  var ZX_SRI = 'sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB';
  function loadZX() { // libreria di lettura codici: caricata solo quando serve (iPhone, app Home Assistant, foto)
    if (window.ZXing) return Promise.resolve(window.ZXing);
    if (zx) return zx;
    zx = new Promise(function (ok, ko) {
      var sc = document.createElement('script'); sc.src = ZX_URL; sc.integrity = ZX_SRI; sc.crossOrigin = 'anonymous';
      sc.onload = function () { window.ZXing ? ok(window.ZXing) : ko(new Error('lib')); };
      sc.onerror = function () { zx = null; ko(new Error('rete')); };
      document.head.appendChild(sc);
    });
    return zx;
  }
  function zxReader(Z) {
    var hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.QR_CODE]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    var r = new Z.MultiFormatReader(); r.setHints(hints); return r;
  }
  function zxDecode(Z, reader, canvas) {
    var lum = new Z.HTMLCanvasElementLuminanceSource(canvas);
    return reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(lum))).getText();
  }
  function disegna(cv, src, sx, sy, sw, sh, k, ruota) {   // copia una parte dell'immagine, anche ruotata di 90 gradi (codici verticali)
    var w = Math.round(sw * k), h = Math.round(sh * k), c = cv.getContext('2d');
    if (!ruota) { cv.width = w; cv.height = h; c.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); return; }
    cv.width = h; cv.height = w; c.setTransform(1, 0, 0, 1, 0, 0); c.translate(h, 0); c.rotate(Math.PI / 2); c.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  }
  /* Su iPhone ogni nuovo accesso alla fotocamera rifa la domanda del permesso: il flusso resta quindi aperto 90 secondi dopo
     una scansione (le scansioni di fila non chiedono nulla) e poi viene rilasciato; si rilascia subito anche se l'app va in secondo piano. */
  var keepTimer = null;
  function rilasciaCamera() {
    clearTimeout(keepTimer); keepTimer = null;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) rilasciaCamera(); });
  function stopScan() {
    clearInterval(scanTimer); scanTimer = null;
    $('vid').srcObject = null; $('scanbox').hidden = true;
    clearTimeout(keepTimer); if (stream) keepTimer = setTimeout(rilasciaCamera, 90000);
  }
  function isPers(c) { return /^PERS\d{9}$/.test(String(c || '')); }   // i miei codici: mai cercati online, scheda a mano
  function gotCode(txt) { var t = String(txt).trim().toUpperCase(); $('bc').value = isPers(t) ? t : (String(txt).replace(/\D/g, '') || txt); stopScan(); lookup(); }
  function startLive() {
    var useNative = 'BarcodeDetector' in window;
    var prep = useNative ? Promise.resolve(null) : loadZX();
    prep.then(function (Z) {
      var reader = Z ? zxReader(Z) : null, cv = document.createElement('canvas'), busy = false, fr = 0;
      if (useNative) detector = detector || new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
      clearTimeout(keepTimer);
      var viva = stream && stream.getVideoTracks().some(function (t) { return t.readyState === 'live'; });
      return (viva ? Promise.resolve(stream) : navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })).then(function (s) {
        stream = s; var v = $('vid'); v.srcObject = s; $('scanbox').hidden = false; v.play();
        try { var tr = s.getVideoTracks()[0]; if (tr && tr.applyConstraints) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {}); } catch (e) { /* ok */ }
        note($('hint'), 'Inquadra il codice a barre, tenendolo fermo e ben illuminato.', '');
        scanTimer = setInterval(function () {
          if (useNative) { detector.detect(v).then(function (c) { if (c && c.length) gotCode(c[0].rawValue); }).catch(function () {}); return; }
          if (!v.videoWidth || busy) return;
          busy = true; fr++;
          try {   // fotogrammi alterni: inquadratura intera e fascia centrale, per ciascuna anche ruotata di 90 gradi (codici in verticale)
            var W = v.videoWidth, H = v.videoHeight, sx = 0, sy = 0, sw = W, sh = H, f = fr % 4, rot = f >= 2;
            if (f === 1) { sx = Math.round(W * 0.05); sw = Math.round(W * 0.9); sy = Math.round(H * 0.25); sh = Math.round(H * 0.5); }   // fascia orizzontale
            if (f === 3) { sx = Math.round(W * 0.25); sw = Math.round(W * 0.5); sy = Math.round(H * 0.05); sh = Math.round(H * 0.9); }   // fascia verticale (ruotata)
            disegna(cv, v, sx, sy, sw, sh, Math.min(1, 1280 / Math.max(sw, sh)), rot);
            gotCode(zxDecode(Z, reader, cv));
          } catch (e) { /* nessun codice in questo fotogramma */ }
          busy = false;
        }, 250);
      });
    }).catch(function (e) {
      note($('hint'), e && e.message === 'rete' ? 'Non riesco a caricare il lettore: serve la connessione. Scatta una foto al codice.' : 'Fotocamera non disponibile o permesso negato: scatta una foto al codice.', 'warn');
      $('scanfile').click();
    });
  }
  function startScan() {
    var live = window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    if (live) { startLive(); return; }
    note($('hint'), 'Fotocamera dal vivo solo con l\'indirizzo sicuro (https). Intanto scatta una foto al codice a barre.', 'warn');
    api('GET', 'api/config').then(function (c) {
      if (c && c.url_sicuro) { var a = el('a', 'btn ghost', 'Apri con l\'indirizzo sicuro'); a.href = c.url_sicuro; a.target = '_top'; $('hint').appendChild(document.createElement('br')); $('hint').appendChild(a); }
    }).catch(function () {});
    $('scanfile').click();
  }
  function scanPhoto(file) { // legge il codice da una foto, senza bisogno di https
    if (!file) return;
    note($('hint'), 'Leggo il codice…', '');
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      loadZX().then(function (Z) {
        var reader = zxReader(Z), cv = document.createElement('canvas'), done = false;
        [1600, 1000, 640].forEach(function (max) {
          if (done) return;
          var k = Math.min(1, max / Math.max(img.width, img.height));
          [false, true].forEach(function (ruota) {
            if (done) return;
            disegna(cv, img, 0, 0, img.width, img.height, k, ruota);
            try { var t = zxDecode(Z, reader, cv); done = true; note($('hint'), '', ''); gotCode(t); } catch (e) { /* riprova ruotando o con un'altra dimensione */ }
          });
        });
        if (!done) note($('hint'), 'Codice non riconosciuto: avvicinati, tieni il codice dritto e ben illuminato, poi riprova.', 'warn');
      }).catch(function () { note($('hint'), 'Non riesco a caricare il lettore: serve la connessione. Digita il codice.', 'warn'); })
        .then(function () { URL.revokeObjectURL(url); $('scanfile').value = ''; });
    };
    img.onerror = function () { note($('hint'), 'Foto non leggibile.', 'warn'); URL.revokeObjectURL(url); };
    img.src = url;
  }


  /* ---------- immagini senza sfondo bianco ---------- */
  var imgCache = {};
  var idbP = null;   // archivio persistente delle miniature gia elaborate (resta tra una apertura e l'altra)
  function idb() {
    if (!idbP) idbP = new Promise(function (ok) {
      try { var rq = indexedDB.open('miniature', 1); rq.onupgradeneeded = function () { rq.result.createObjectStore('i'); }; rq.onsuccess = function () { ok(rq.result); }; rq.onerror = function () { ok(null); }; } catch (e) { ok(null); }
    });
    return idbP;
  }
  function idbGet(k, cb) { idb().then(function (db) { if (!db) return cb(null); try { var r = db.transaction('i').objectStore('i').get(k); r.onsuccess = function () { cb(r.result || null); }; r.onerror = function () { cb(null); }; } catch (e) { cb(null); } }); }
  function idbPut(k, v) { idb().then(function (db) { try { if (db) db.transaction('i', 'readwrite').objectStore('i').put(v, k); } catch (e) { /* non salva: pazienza */ } }); }
  function cleanImg(url, cb) {
    if (imgCache[url]) { cb(imgCache[url]); return; }
    idbGet('v1|' + url, function (hit) { if (hit) { imgCache[url] = hit; cb(hit); } else cleanImg2(url, cb); });
  }
  function cleanImg2(url, cb) { // toglie il bianco collegato ai bordi; se l'immagine non e leggibile, usa l'originale
    var im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer';
    im.onload = function () {
      try {
        var k = Math.min(1, 120 / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, w, h);
        var d = cx.getImageData(0, 0, w, h), px = d.data, seen = new Uint8Array(w * h), stack = [], i;
        function bianco(p) { var o = p * 4; return px[o + 3] < 20 || (px[o] > 232 && px[o + 1] > 232 && px[o + 2] > 232 && Math.max(px[o], px[o + 1], px[o + 2]) - Math.min(px[o], px[o + 1], px[o + 2]) < 18); }
        for (i = 0; i < w; i++) { stack.push(i, (h - 1) * w + i); }
        for (i = 0; i < h; i++) { stack.push(i * w, i * w + w - 1); }
        while (stack.length) {
          var p = stack.pop(); if (seen[p] || !bianco(p)) continue; seen[p] = 1; px[p * 4 + 3] = 0;
          var x = p % w; if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1); if (p >= w) stack.push(p - w); if (p < w * (h - 1)) stack.push(p + w);
        }
        cx.putImageData(d, 0, 0); imgCache[url] = cv.toDataURL('image/png'); idbPut('v1|' + url, imgCache[url]); cb(imgCache[url]);
      } catch (e) { imgCache[url] = url; cb(url); }
    };
    im.onerror = function () { cb(''); };
    im.src = url;
  }
  var lazyIO = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { lazyIO.unobserve(e.target); var u = e.target._u; e.target._u = null; if (u) thumb(e.target, u, true); } });
  }, { rootMargin: '300px' }) : null;
  function thumbLazy(box, url) { if (!lazyIO) { thumb(box, url, true); return; } box._u = url; lazyIO.observe(box); }
  function thumb(box, url, now) {
    cleanImg(url, function (u) { if (!u) return; var im = document.createElement('img'); im.src = u; im.alt = ''; box.appendChild(im); });
  }

  /* ---------- scheda prodotto ---------- */
  function secTxt(titolo, testo) { if (!testo) return null; var s = el('div', 'sc-sec'); s.appendChild(el('h3', '', titolo)); s.appendChild(el('p', '', testo)); return s; }
  function openScheda(barcode) {
    st.schedaBc = barcode; var box = $('sc-body'); box.textContent = 'Carico…'; $('scheda').hidden = false; $('sc-close').focus();
    api('GET', 'api/scheda/' + barcode).then(function (p) {
      box.textContent = '';
      var tot = p.totale || 0, min = p.scorta_minima || 0, tt = p.totale_tipo == null ? tot : p.totale_tipo;
      var stato = tot <= 0 ? ['zero', 'Esaurito'] : (min > 0 && tt <= min ? ['low', 'Sotto scorta'] : ['ok', 'In casa']);
      /* testata: immagine grande, nome, marca, codice */
      var head = el('div', 'sc-hero'), im = el('div', 'sc-img'), t = el('div', 'sc-tit');
      if (p.immagine) thumb(im, p.immagine); else im.appendChild(el('span', 'sc-noimg', '📦'));
      var h2 = el('h2', '', p.nome || 'Prodotto'); h2.id = 'sc-nome';
      if (!st.ro) { var pen = el('button', 'sq pen', '✎'); pen.type = 'button'; pen.setAttribute('aria-label', 'Modifica nome, marca e confezione'); pen.addEventListener('click', function () { editDati(box, p, head); }); h2.appendChild(document.createTextNode(' ')); h2.appendChild(pen); }
      t.appendChild(h2);
      var m = [p.marca, p.confezione].filter(Boolean).join(' · '); if (m) t.appendChild(el('div', 'sc-marca', m));
      t.appendChild(el('div', 'sc-cod', 'Codice ' + p.barcode));
      if (window.mostraEtichettaStampante && /^(PERS|2999)\d{9}/.test(String(p.barcode))) {   // etichetta con QR per la stampante termica: solo per i miei codici (PERS…, o i vecchi 2999…)
        var sb = el('button', 'btn ghost mio-cod', 'Etichetta per la stampante'); sb.type = 'button';
        sb.addEventListener('click', function () { window.mostraEtichettaStampante(String(p.barcode), api, toast); }); t.appendChild(sb);
      }
      if (window.chatAiCasa && /^(PERS|2999)\d{9}/.test(String(p.barcode))) {   // prodotto fatto in casa: chat con l'AI con il primo messaggio gia scritto
        var ca = el('button', 'btn ghost mio-cod', '🤖 Chiedi all\'AI (stime indicative)'); ca.type = 'button';
        ca.addEventListener('click', function () { window.chatAiCasa(String(p.barcode), api, toast, function () { azzeraCache(); openScheda(p.barcode); }); }); t.appendChild(ca);
      }
      head.appendChild(im); head.appendChild(t); box.appendChild(head);
      /* percorso: categoria › sottocategoria, tipo */
      var pills = el('div', 'pills');
      function pillola(testo, cls, titolo, cat, sotto, tipo) {   // tocca: elenco dei prodotti di quella categoria, sottocategoria o tipo
        var b = el('button', cls, testo); b.type = 'button'; b.setAttribute('aria-label', titolo);
        b.addEventListener('click', function () { vediProdotti(cat, sotto, tipo); }); pills.appendChild(b);
      }
      if (p.categoria) pillola(p.categoria, 'cat', 'Vedi tutti i prodotti della categoria ' + p.categoria, p.categoria, '', '');
      if (p.sottocategoria) pillola(p.sottocategoria, 'cat', 'Vedi tutti i prodotti della sottocategoria ' + p.sottocategoria, p.categoria, p.sottocategoria, '');
      if (p.tipo) pillola('Tipo · ' + p.tipo, 'tipo', 'Vedi tutti i prodotti del tipo ' + p.tipo, '', '', p.tipo);
      box.appendChild(pills);
      /* giacenza: numero grande + stato + dove */
      var gi = el('div', 'sc-stock ' + stato[0]), gn = el('div', 'sc-num'); gn.appendChild(el('b', '', String(tot))); gn.appendChild(el('small', '', 'pz in casa'));
      var gs = el('div', 'sc-stat'); gs.appendChild(el('span', 'sc-badge', stato[1]));
      gs.appendChild(el('span', 'sc-min', min > 0 ? 'Scorta minima del tipo: ' + min + (p.tipo && p.totale_tipo != null ? ' · in casa per tutto il tipo: ' + p.totale_tipo : '') : 'Nessuna scorta minima (compare in lista quando è finito)'));
      gi.appendChild(gn); gi.appendChild(gs); box.appendChild(gi);
      if ((p.giacenze || []).length) {
        var dove = el('div', 'sc-dove');
        (p.giacenze || []).forEach(function (x) { var c = el('div', 'sc-luogo'); c.appendChild(el('span', '', (x.luogo === 'Cantina' ? '🏚️ ' : '🏠 ') + x.luogo + (x.categoria ? ' · ' + x.categoria : ''))); c.appendChild(el('b', '', String(x.qta))); dove.appendChild(c); });
        box.appendChild(dove);
      }
      /* punteggi: tre badge colorati */
      if (p.punteggi) {
        var pb = el('div', 'sc-score');
        p.punteggi.split('|').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) {
          var mm = /^(Nutri|NOVA|Eco)\s*(\S+)?\s*(.*)$/i.exec(x), nome = mm ? mm[1] : x, val = mm ? (mm[3] || mm[2] || '') : '';
          var cl = /🟢|🟩/.test(x) ? 'g' : /🟡|🟨/.test(x) ? 'y' : /🟠|🟧/.test(x) ? 'o' : /🔴|🟥/.test(x) ? 'r' : /🔵|UNKNOWN/i.test(x) ? 'u' : '';
          if (/NOVA/i.test(nome) && /^[1-4]$/.test(val)) cl = ['g', 'y', 'o', 'r'][+val - 1];
          if (/Eco/i.test(nome) && /^[A-E]$/i.test(val)) cl = {A: 'g', B: 'g', C: 'y', D: 'o', E: 'r'}[val.toUpperCase()];
          if (/Nutri/i.test(nome) && /^[A-E]$/i.test(val)) cl = {A: 'g', B: 'g', C: 'y', D: 'o', E: 'r'}[val.toUpperCase()];
          var c = el('div', 'sc-sc ' + cl); c.appendChild(el('small', '', nome)); c.appendChild(el('b', '', val && val.length < 9 ? val : '?'));
          var V = (val || '').toUpperCase(), nut = {A: 'Ottima', B: 'Buona', C: 'Media', D: 'Scarsa', E: 'Pessima'}, eco = {A: 'Impatto molto basso', B: 'Impatto basso', C: 'Impatto medio', D: 'Impatto alto', E: 'Impatto molto alto'},
              nova = {'1': 'Non lavorato', '2': 'Ingrediente culinario', '3': 'Lavorato', '4': 'Ultra-lavorato'};
          var cap = /Nutri/i.test(nome) ? (nut[V] ? 'Qualità ' + nut[V].toLowerCase() : 'Non calcolato') : /NOVA/i.test(nome) ? (nova[V] || 'Non calcolato') : /Eco/i.test(nome) ? (eco[V] || 'Non calcolato') : '';
          if (cap) c.appendChild(el('i', '', cap)); pb.appendChild(c);
        });
        box.appendChild(pb);
        box.appendChild(el('p', 'sc-leg', 'Nutri-Score: qualità nutrizionale da A (migliore) a E · NOVA: grado di lavorazione da 1 (naturale) a 4 (ultra-lavorato) · Eco-Score: impatto ambientale da A (basso) a E (alto).'));
      }
      /* carichi ancora presenti (FIFO: gli scarichi tolgono prima i piu vecchi, restano i piu recenti) */
      if (p.carichi && p.carichi.length) {
        var sd = el('div', 'sc-sec'); sd.appendChild(el('h3', '', '📦 Carichi presenti'));
        sd.appendChild(el('p', 'sc-leg', 'Dal più recente. Gli scarichi tolgono prima i carichi più vecchi (FIFO): qui vedi ciò che resta.'));
        p.carichi.forEach(function (s) {
          var r = el('div', 'm'), t = (s.caricato || 'data n.d.') + ' · ' + s.qta + ' pz · ' + s.luogo;
          if (s.scadenza) { var q = s.giorni < 0 ? 'scaduto da ' + (-s.giorni) + ' g' : s.giorni === 0 ? 'scade oggi' : s.giorni === 1 ? 'domani' : 'tra ' + s.giorni + ' giorni'; t += ' · scade ' + s.scadenza + ' (' + q + ')'; if (s.giorni <= 7) r.className = 'note warn'; }
          r.textContent = t; sd.appendChild(r);
        });
        box.appendChild(sd);
      }
      /* nutrizione: riquadri con emoji e valore */
      if (p.nutrizione) {
        var ns = el('div', 'sc-sec'); ns.appendChild(el('h3', '', 'Valori per 100 g'));
        var ng = el('div', 'sc-nutri');
        p.nutrizione.split('|').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) {
          var mm = /^(\S+)\s+([\d.,]+)\s*(kcal|g|mg)?\s*(.*)$/.exec(x), c = el('div', 'sc-n');
          if (mm) { c.appendChild(el('span', 'e', mm[1])); c.appendChild(el('b', '', mm[2] + (mm[3] ? ' ' + mm[3] : ''))); c.appendChild(el('small', '', mm[4] || '')); }
          else c.appendChild(el('small', '', x));
          ng.appendChild(c);
        });
        ns.appendChild(ng); box.appendChild(ns);
      }
      /* adatto a / allergeni: chip */
      var chips = [];
      if (p.free_from) p.free_from.split(/[|,]/).forEach(function (x) { x = x.trim(); if (x) chips.push([x, 'ok']); });
      var comp = p.composizione || '', allerg = '';
      var ma = /⚠️?\s*Allergeni:\s*([^—]+)/i.exec(comp); if (ma) { allerg = ma[1]; allerg.split(/[,;]/).forEach(function (x) { x = x.trim(); if (x) chips.push(['⚠️ ' + x, 'warn']); }); }
      if (chips.length) { var cs = el('div', 'sc-sec'); cs.appendChild(el('h3', '', 'Adatto a e allergeni')); var cw = el('div', 'sc-chips'); chips.forEach(function (c) { cw.appendChild(el('span', c[1], c[0])); }); cs.appendChild(cw); box.appendChild(cs); }
      /* testi lunghi: sezioni da aprire */
      function acc(titolo, testo, aperta) {
        if (!testo) return;
        var d = el('details', 'sc-acc'); d.open = !!aperta; d.appendChild(el('summary', '', titolo));
        var pp = el('p', '', testo); d.appendChild(pp); box.appendChild(d);
      }
      acc('🧪 Ingredienti', comp.replace(/\s*—\s*⚠️?\s*Allergeni:[^—]*/i, '').replace(/^🧪\s*Ingredienti:\s*/i, '').trim(), false);
      acc('🌍 Produttore e dettagli', (p.dettagli || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean).join('\n'), false);
      /* modifica: classificazione e scorta, raccolte in una sezione */
      if (!st.ro) {
        var ed = el('details', 'sc-acc modifica'); ed.appendChild(el('summary', '', '✎ Modifica classificazione e scorta'));
        editSotto(ed, p); editTipo(ed, p); if (p.tipo) editScorta(ed, p); box.appendChild(ed);
        eliminaProdotto(ed, p);
        if (window.editInfoCasa && /^(PERS|2999)\d{9}/.test(String(p.barcode))) {   // mio prodotto: ingredienti, valori e note a mano
          var ei = el('details', 'sc-acc modifica'); ei.appendChild(el('summary', '', '✎ Ingredienti, valori e note'));
          window.editInfoCasa(ei, p, api, toast, function () { azzeraCache(); openScheda(p.barcode); }); box.appendChild(ei);
        }
      }
      /* riciclo della confezione: ultima informazione, un colpo d'occhio (materiale → bidone) */
      var DEST = [[/tetra|poliaccopp|brik|cartone per bevande/i, 'Carta', 'carta'], [/carta|cartone|cartoncino/i, 'Carta', 'carta'],
                  [/vetro|barattolo/i, 'Vetro', 'vetro'], [/alluminio|acciaio|latta|metall|lattina|banda stagnata/i, 'Metalli', 'metallo'],
                  [/plastic|pet|hdpe|ldpe|pp\b|ps\b|pvc|film|sacchett|busta/i, 'Plastica', 'plastica'], [/organic|umido|bucce|residui/i, 'Umido', 'umido'],
                  [/legno|sughero/i, 'Isola ecologica', 'legno']];
      var rs = el('div', 'sc-sec sc-ric'); rs.appendChild(el('h3', '', '♻️ Smaltimento'));
      var parti = (p.smaltimento || '').split(/\s{2,}|\||;|,/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!parti.length) rs.appendChild(el('p', 'note', 'Nessuna indicazione: guarda le scritte sulla confezione.'));
      else {
        var rw = el('div', 'sc-bins');
        parti.forEach(function (x) {
          var d = DEST.filter(function (q) { return q[0].test(x); })[0], r = el('div', 'sc-bin ' + (d ? d[2] : 'indiff'));
          r.appendChild(el('span', 'm', x)); r.appendChild(el('b', '', '→ ' + (d ? d[1] : 'Indifferenziato'))); rw.appendChild(r);
        });
        rs.appendChild(rw); rs.appendChild(el('small', 'sc-leg', 'Indicativo: le regole cambiano da comune a comune.'));
      }
      box.appendChild(rs);
      if (p.aggiornato) box.appendChild(el('div', 'sc-agg', 'Dati aggiornati il ' + p.aggiornato));
    }).catch(function (e) { box.textContent = 'Scheda non disponibile: ' + e.message; });
  }
  function editDati(box, p, head) {   // matita: nome, marca e confezione a mano
    if ($('sc-dati')) { $('sc-dati').remove(); return; }
    var f = el('div', 'sc-sec edit'); f.id = 'sc-dati'; f.appendChild(el('h3', '', 'Modifica il prodotto'));
    var nome = campoTesto(f, 'Nome', p.nome), marca = campoTesto(f, 'Marca', p.marca), conf = campoTesto(f, 'Confezione', p.confezione);
    var bt = el('div', 'btns'), ok = el('button', 'btn primary', 'Salva'), no = el('button', 'btn', 'Annulla'); ok.type = no.type = 'button'; bt.appendChild(ok); bt.appendChild(no); f.appendChild(bt);
    head.parentNode.insertBefore(f, head.nextSibling);
    no.addEventListener('click', function () { f.remove(); });
    ok.addEventListener('click', function () {
      if (!nome.value.trim()) { toast('Il nome non può essere vuoto.', true); return; }
      ok.disabled = true;
      api('PATCH', 'api/prodotto/' + p.barcode + '/dati', { nome: nome.value.trim(), marca: marca.value.trim(), confezione: conf.value.trim() }).then(function () {
        toast('Prodotto aggiornato.'); azzeraCache(); openScheda(p.barcode);
      }).catch(function (e) { toast('Non salvato: ' + e.message, true); ok.disabled = false; });
    });
  }
  function stepper(inp) {   // - e + accanto a un campo numerico: niente tastiera
    var w = el('div', 'stp'), m = el('button', 'sq', '−'), pl = el('button', 'sq', '+');
    m.type = pl.type = 'button'; m.setAttribute('aria-label', 'Diminuisci'); pl.setAttribute('aria-label', 'Aumenta');
    inp.readOnly = true; inp.inputMode = 'none';
    var val = function () { var n = Number(inp.value); return isFinite(n) ? n : 0; };
    m.addEventListener('click', function () { inp.value = String(Math.max(0, val() - 1)); });
    pl.addEventListener('click', function () { inp.value = String(Math.min(999, val() + 1)); });
    w.appendChild(m); w.appendChild(inp); w.appendChild(pl); return w;
  }
  function eliminaProdotto(box, p) {   // elimina il prodotto dal catalogo (due tocchi: il secondo conferma)
    var w = el('div', 'sc-sec edit'), b = el('button', 'btn danger', '🗑 Elimina il prodotto'); b.type = 'button'; w.appendChild(b);
    var avviso = el('p', 'note warn', ''); avviso.hidden = true; w.appendChild(avviso); box.appendChild(w);
    b.addEventListener('click', function () {
      if (avviso.hidden) {
        avviso.hidden = false; b.textContent = 'Sì, elimina definitivamente';
        avviso.textContent = 'Verranno tolti dal foglio la scheda «' + (p.nome || p.barcode) + '», tutti i suoi movimenti (giacenza ' + (p.totale || 0) + ') e i codici collegati. Non si può annullare.';
        setTimeout(function () { if (b.isConnected && !b.disabled) { avviso.hidden = true; b.textContent = '🗑 Elimina il prodotto'; } }, 8000);
        return;
      }
      b.disabled = true;
      api('DELETE', 'api/prodotto/' + encodeURIComponent(p.barcode)).then(function () { toast('Prodotto eliminato.'); azzeraCache(); closeScheda(); try { loadStock(); } catch (e) { /* ok */ } })
        .catch(function (e) { toast('Non eliminato: ' + e.message, true); b.disabled = false; avviso.hidden = true; b.textContent = '🗑 Elimina il prodotto'; });
    });
  }
  function editScorta(box, p) {   // la scorta minima e del TIPO: vale per tutti i prodotti di quel tipo
    var s = el('div', 'sc-sec'); s.appendChild(el('h3', '', 'Scorta minima del tipo «' + p.tipo + '»'));
    var row = el('div', 'sc-edit'), inp = el('input', ''), ok = el('button', 'btn primary', 'Salva'); ok.type = 'button';
    inp.type = 'number'; inp.min = '0'; inp.max = '999'; inp.step = '1'; inp.inputMode = 'numeric'; inp.value = String(p.scorta_minima || 0); inp.setAttribute('aria-label', 'Scorta minima');
    row.appendChild(stepper(inp)); row.appendChild(ok); s.appendChild(row);
    s.appendChild(el('p', 'note', 'Quando la giacenza totale del tipo scende a questo numero, finisce nella lista della spesa. Con 0 non serve tenerne in casa, ma quando è finito compare comunque in lista.'));
    box.appendChild(s);
    ok.addEventListener('click', function () {
      ok.disabled = true;
      api('POST', 'api/tipi/scorta', { tipo: p.tipo, scorta: Number(inp.value) }).then(function (r) {
        toast('Scorta minima di «' + r.tipo + '»: ' + r.scorta_minima + '.'); st.stock = []; st.prod = null; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } openScheda(p.barcode);
      }).catch(function (e) { toast('Non salvato: ' + e.message, true); }).then(function () { ok.disabled = false; });
    });
  }
  function editSotto(box, p) {   // la sottocategoria e del prodotto: si cambia qui, non con un movimento
    var s = el('div', 'sc-sec'); s.appendChild(el('h3', '', 'Cambia sottocategoria'));
    var row = el('div', 'sc-edit'), sel = el('select', ''), ok = el('button', 'btn primary', 'Salva'); ok.type = 'button'; sel.setAttribute('aria-label', 'Nuova sottocategoria');
    row.appendChild(sel); row.appendChild(ok); s.appendChild(row); box.appendChild(s);
    (st.cats ? Promise.resolve(st.cats) : api('GET', 'api/categorie').then(function (c) { st.cats = c || []; return st.cats; })).then(function (cs) {
      var c = cs.filter(function (x) { return x.categoria === p.categoria; })[0];
      ((c && c.sottocategorie) || []).forEach(function (x) { var o = el('option', '', x); o.value = x; sel.appendChild(o); });
      sel.value = p.sottocategoria;
    });
    ok.addEventListener('click', function () {
      ok.disabled = true;
      api('PATCH', 'api/prodotto/' + p.barcode, { sottocategoria: sel.value }).then(function (r) { toast('Sottocategoria cambiata (' + r.movimenti_aggiornati + ' movimenti aggiornati).'); st.stock = []; st.prod = null; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } openScheda(p.barcode); })
        .catch(function (e) { toast('Non salvato: ' + e.message, true); }).then(function () { ok.disabled = false; });
    });
  }
  function editTipo(box, p) {   // il tipo e del prodotto: menu dei tipi esistenti, oppure uno nuovo (va in Da fare per la scorta)
    var s = el('div', 'sc-sec'); s.appendChild(el('h3', '', 'Cambia tipo'));
    var row = el('div', 'sc-edit'), sel = el('select', ''), ok = el('button', 'btn primary', 'Salva'); ok.type = 'button'; sel.setAttribute('aria-label', 'Tipo');
    var nu = el('input'); nu.type = 'text'; nu.placeholder = 'Nome del nuovo tipo'; nu.hidden = true; nu.setAttribute('aria-label', 'Nome del nuovo tipo');
    row.appendChild(sel); row.appendChild(ok); s.appendChild(row); s.appendChild(nu); box.appendChild(s);
    var tutti = false;
    function riempi() {   // menu filtrato: i tipi dei prodotti della stessa sottocategoria, poi della stessa categoria; «Tutti i tipi» li mostra tutti
      sel.textContent = '';
      var lista = (st.tipi || []).slice(), pr = st.prod || [];
      var vicini = {}, stessaCat = {};
      pr.forEach(function (r) { var t = (r.tipo || '').trim(); if (!t) return; if (r.categoria === p.categoria) { stessaCat[t.toLowerCase()] = 1; if (r.sotto === p.sottocategoria) vicini[t.toLowerCase()] = 1; } });
      var filtro = Object.keys(vicini).length ? vicini : stessaCat, usaFiltro = !tutti && Object.keys(filtro).length > 0;
      var mostra = lista.filter(function (x) { return !usaFiltro || filtro[x.toLowerCase()] || x.toLowerCase() === (p.tipo || '').toLowerCase(); });
      if (p.tipo && mostra.map(function (x) { return x.toLowerCase(); }).indexOf(p.tipo.toLowerCase()) < 0) mostra.push(p.tipo);
      mostra.sort(function (a, b) { return a.localeCompare(b, 'it'); });
      var v = el('option', '', '— nessun tipo —'); v.value = ''; sel.appendChild(v);
      mostra.forEach(function (x) { var o = el('option', '', x); o.value = x; sel.appendChild(o); });
      if (usaFiltro) { var tt = el('option', '', 'Tutti i tipi…'); tt.value = '__tutti'; sel.appendChild(tt); }
      var n = el('option', '', '➕ Nuovo tipo…'); n.value = '__nuovo'; sel.appendChild(n);
      var cur = mostra.filter(function (x) { return x.toLowerCase() === (p.tipo || '').toLowerCase(); })[0]; sel.value = cur || '';
      h3.textContent = usaFiltro ? 'Cambia tipo (' + (p.sottocategoria || p.categoria) + ')' : 'Cambia tipo';
    }
    var h3 = s.querySelector('h3');
    Promise.all([st.tipi ? 0 : api('GET', 'api/tipi').then(function (t) { st.tipi = t || []; }).catch(function () { st.tipi = []; }),
                 st.prod ? 0 : api('GET', 'api/prodotti').then(function (r) { st.prod = r || []; }).catch(function () { st.prod = []; })]).then(riempi);
    sel.addEventListener('change', function () { if (sel.value === '__tutti') { tutti = true; riempi(); return; } nu.hidden = sel.value !== '__nuovo'; if (!nu.hidden) nu.focus(); });
    ok.addEventListener('click', function () {
      var t = sel.value === '__nuovo' ? nu.value.trim() : sel.value;
      if (!t) { toast(sel.value === '__nuovo' ? 'Scrivi il nome del nuovo tipo.' : 'Scegli un tipo.', true); return; }
      ok.disabled = true;
      api('PATCH', 'api/prodotto/' + p.barcode + '/tipo', { tipo: t }).then(function (r) {
        toast(r.nuovo ? 'Tipo «' + r.tipo + '» nuovo: imposta la scorta in «Da fare».' : 'Tipo cambiato in «' + r.tipo + '».');
        st.tipi = null; st.stock = []; st.prod = null; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } aggiornaConteggi(true); openScheda(p.barcode);
      }).catch(function (e) { toast('Non salvato: ' + e.message, true); }).then(function () { ok.disabled = false; });
    });
  }
  function closeScheda() { $('scheda').hidden = true; }

  /* ---------- stock ---------- */
  /* ---- ordine degli elenchi e valori predefiniti di Movimento (impostazioni) ---- */
  function ordineAttivo() { return (window.impValori || {}).ordine || 'nome'; }
  function cmpOrd(a, b, o) { if (o === 'scadenza') return (a.scad || '9999').localeCompare(b.scad || '9999'); if (o === 'recenti') return (b.ultimo || '').localeCompare(a.ultimo || ''); return 0; }
  function migliore(list, o) { var m = list[0]; list.forEach(function (r) { if (cmpOrd(r, m, o) < 0) m = r; }); return m; }
  function qtaPredefinita() { var n = parseInt((window.impValori || {}).mov_qta, 10); return n > 0 ? n : 1; }
  (function () {
    var prec = window.impInApplica, primo = true, ultimoOrd = null;
    window.impInApplica = function (v) {
      if (prec) { try { prec(v); } catch (e) { /* ok */ } }
      if (primo || ($('bc') && !$('bc').value && st.known === null)) {   // valori iniziali del Movimento: all'apertura e, dopo una modifica, se non stai scrivendo
        var cambia = primo || window.__movDef !== (v.mov_luogo + '|' + v.mov_qta);
        if (cambia) { if (v.mov_luogo) st.luogo = v.mov_luogo; if ($('luogo')) buildSeg('luogo', LUOGHI, 'luogo'); setQta(parseInt(v.mov_qta, 10) > 0 ? parseInt(v.mov_qta, 10) : 1); }
      }
      window.__movDef = v.mov_luogo + '|' + v.mov_qta; primo = false;
      if (ultimoOrd !== null && ultimoOrd !== v.ordine) { try { if ($('stock') && st.stock && st.stock.length) renderStock(); if ($('prodlist') && st.prod && st.prod.length) renderProd(); } catch (e) { /* ok */ } }
      ultimoOrd = v.ordine;
    };
  })();
  function loadStock() {
    if (!st.stock || !st.stock.length) { try { st.stock = conCoda(JSON.parse(localStorage.getItem('stockCache') || 'null') || []); } catch (e) { st.stock = []; } if (st.stock.length) renderStock(); }   // subito la copia salvata
    api('GET', 'api/stock').then(function (r) {
      r = r || []; var grezzo = JSON.stringify(r); r = conCoda(r); var nuovo = JSON.stringify(r), vecchio = JSON.stringify(st.stock || []);
      st.stock = r; $('sub').textContent = r.length + ' prodotti';
      if (nuovo !== vecchio || !$('stock').children.length) renderStock();   // non ridisegna se non e cambiato nulla
      try { localStorage.setItem('stockCache', grezzo); } catch (e) { /* spazio pieno: pazienza */ }
    }).catch(function (e) { toast('Stock non caricato: ' + e.message, true); });
  }
  function buildChips() {
    var box = $('chips'); box.textContent = '';
    ['Tutti', 'Casa', 'Cantina', 'Sotto scorta'].forEach(function (f) {
      var b = el('button', 'chip', f); b.type = 'button'; b.setAttribute('aria-pressed', String(st.filtro === f));
      b.addEventListener('click', function () { st.filtro = f; buildChips(); renderStock(); });
      box.appendChild(b);
    });
  }
  /* riga di elenco accessibile: voce di una lista; le due azioni dello scorrimento (+1 Carico / −1 Scarico) esistono anche come pulsanti
     veri, nascosti alla vista ma raggiungibili con VoiceOver e con la tastiera (compaiono quando prendono il focus) */
  function voceRiga(elenco, contenuto, nome, fPiu, fMeno) {
    var rg = el('div', 'rg'); rg.setAttribute('role', 'listitem'); rg.appendChild(contenuto);
    var az = el('div', 'sr rg-az'), pi = el('button', '', '+1 Carico'), me = el('button', '', '−1 Scarico');
    pi.type = me.type = 'button'; pi.setAttribute('aria-label', 'Carica 1: ' + nome); me.setAttribute('aria-label', 'Scarica 1: ' + nome);
    pi.addEventListener('click', fPiu); me.addEventListener('click', fMeno);
    az.appendChild(pi); az.appendChild(me); rg.appendChild(az); elenco.appendChild(rg); return rg;
  }
  function isLow(r) { return r.minima > 0 && (r.tot_tipo == null ? r.qta : r.tot_tipo) <= r.minima; }
  function renderStock() {
    var q = $('q').value.trim().toLowerCase(), box = $('stock'), groups = {}, order = [], ord = ordineAttivo();
    box.textContent = '';
    st.stock.filter(function (r) {
      if (st.filtro === 'Casa' || st.filtro === 'Cantina') { if (r.luogo !== st.filtro) return false; }
      if (st.filtro === 'Sotto scorta' && !isLow(r)) return false;
      return !q || [r.nome, r.marca, r.categoria, r.sotto, r.tipo].join(' ').toLowerCase().indexOf(q) >= 0;
    }).forEach(function (r) { var g = r.categoria || 'Altro'; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(r); });
    if (!order.length) { box.appendChild(el('p', 'empty', 'Nessun prodotto trovato.')); return; }
    if (ord !== 'nome') order.sort(function (a, b) { return cmpOrd(migliore(groups[a], ord), migliore(groups[b], ord), ord) || a.localeCompare(b, 'it'); });
    order.forEach(function (g) {
      var d = el('details', 'g'); d.open = true; var sg = el('summary', ''); var ct = el('span', 'ct', g + ' (' + groups[g].length + ')'); ct.appendChild(el('span', 'cs', '')); sg.appendChild(ct); d.appendChild(sg);
      var sub = {}, sord = [];   // dentro la categoria, le sottocategorie aggregano come le categorie
      groups[g].forEach(function (r) { var s = r.sotto || 'Altro'; if (!sub[s]) { sub[s] = []; sord.push(s); } sub[s].push(r); });
      sord.sort(function (x, y) { if (ord !== 'nome') return cmpOrd(migliore(sub[x], ord), migliore(sub[y], ord), ord) || x.localeCompare(y, 'it'); if (x === 'Altro') return 1; if (y === 'Altro') return -1; return x.localeCompare(y, 'it'); });
      sord.forEach(function (sn) {
       var ds = el('details', 'g sub'); ds.open = true; var pz = 0; sub[sn].forEach(function (r) { pz += r.qta || 0; });
       var sm = el('summary', ''); sm.appendChild(el('span', 'gn', sn)); var sc = el('span', 'gc', ''); sc.appendChild(el('b', '', pz + ' pz')); sc.appendChild(document.createTextNode(' · ' + sub[sn].length)); sm.appendChild(sc); ds.appendChild(sm);
       var lst = el('div', 'rg-lista'); lst.setAttribute('role', 'list'); lst.setAttribute('aria-label', sn);
       sub[sn].sort(function (a, b) {   // dentro la sottocategoria: per tipo (senza tipo in fondo), poi per nome; con l'ordine scelto prima scadenza o ultimo carico
        if (ord !== 'nome') { var c0 = cmpOrd(a, b, ord); if (c0) return c0; return String(a.nome).localeCompare(String(b.nome), 'it') || String(a.luogo).localeCompare(String(b.luogo), 'it'); }
        var ta = (a.tipo || '').trim(), tb = (b.tipo || '').trim();
        if (!ta !== !tb) return ta ? -1 : 1;
        return ta.localeCompare(tb, 'it') || String(a.nome).localeCompare(String(b.nome), 'it') || String(a.luogo).localeCompare(String(b.luogo), 'it');
       });
       sub[sn].forEach(function (r) {
        var it = el('div', 'item'), n = el('div', 'n'), th = el('div', 'th');
        if (r.img) thumbLazy(th, r.img);
        it.appendChild(th); it.tabIndex = 0; it.setAttribute('role', 'button'); it.setAttribute('aria-label', 'Apri la scheda di ' + r.nome + ', quantità ' + r.qta + ', ' + (isLow(r) ? 'sotto scorta' : 'ok'));
        (function (bc) { it.addEventListener('click', function () { openScheda(bc); }); it.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openScheda(bc); } }); })(r.barcode);
        n.appendChild(el('b', '', r.nome));
        var sub = [r.marca, r.conf].filter(Boolean).join(' · '); if (sub) n.appendChild(el('span', 'sub2', sub));
        if (r.tipo) n.appendChild(el('span', 'tipo', r.tipo)); n.appendChild(el('span', '', [r.sotto, r.luogo].filter(Boolean).join(' · ')));
        it.appendChild(n); it.appendChild(el('span', 'badge' + (isLow(r) ? ' low' : ''), isLow(r) ? 'Sotto scorta' : 'Ok'));
        it.appendChild(el('div', 'qta', String(r.qta)));
        voceRiga(lst, swipeRiga(it, { right: { label: '+1 Carico', ok: function () { return !st.ro; }, fn: function () { movRapidoStock('Carico', r); } },
                                      left: { label: '−1 Scarico', ok: function () { return !st.ro && r.qta > 0; }, fn: function () { movRapidoStock('Scarico', r); } } }), r.nome,
          function () { movRapidoStock('Carico', r); }, function () { movRapidoStock('Scarico', r); });
       });
       ds.appendChild(lst); d.appendChild(ds);
      });
      box.appendChild(d);
    });
    titoliFissi();
  }
  /* il titolo fisso della categoria diventa «Categoria • Sottocategoria» mentre si scorre dentro una sottocategoria */
  function titoliFissi() {
    document.querySelectorAll('#stock > details.g').forEach(function (d) {
      var sg = d.querySelector(':scope > summary'), cs = sg && sg.querySelector('.cs'); if (!cs) return;
      var linea = sg.getBoundingClientRect().bottom, nome = '';
      d.querySelectorAll(':scope > details.sub').forEach(function (ds) {
        var s = ds.querySelector('summary').getBoundingClientRect(), r = ds.getBoundingClientRect();
        if (d.open && s.bottom <= linea + 1 && r.bottom > linea + 1) nome = ds.querySelector('.gn').textContent;
      });
      var t = nome ? ' • ' + nome : ''; if (cs.textContent !== t) cs.textContent = t;
    });
  }
  (function () { var occ = false; window.addEventListener('scroll', function () { if (occ) return; occ = true; requestAnimationFrame(function () { occ = false; if (!$('v-stock').hidden) titoliFissi(); }); }, true); })();



  /* ---------- controllo inventario: elenco con + e − ---------- */
  /* Ogni tocco cambia subito il numero; dopo 1,2 secondi senza altri tocchi sulla riga parte UN solo movimento (Carico o Scarico) della differenza. */
  var ctrl = { luogo: 'Tutti', pend: {}, ui: {}, gr: {}, caricato: false };
  var CTRL_ATTESA = 1200;
  function ctrlK(r) { return [r.barcode || r.nome, r.luogo || 'Casa', r.categoria || ''].join('|'); }
  function ctrlQ(r) { var p = ctrl.pend[ctrlK(r)]; return Math.round(((r.qta || 0) + (p ? p.d : 0)) * 100) / 100; }
  function ctrlNonInviate() { var k, n = 0; for (k in ctrl.pend) if (ctrl.pend[k].d) n++; return n; }
  function ctrlStato() {
    var n = 0, k; for (k in ctrl.pend) if (ctrl.pend[k].d || ctrl.pend[k].invio) n++;
    var e = $('ctrl-stato'); if (!e) return; e.textContent = '';
    var q = CODA ? CODA.conta() : 0, base = n ? 'Salvo ' + n + (n === 1 ? ' modifica…' : ' modifiche…') : (ctrl.salvato ? (q ? '✓ Salvato sul telefono' : '✓ Tutto salvato') : '');
    if (q) base += (base ? ' · ' : '') + q + (q === 1 ? ' azione in coda: parte da sola col ritorno della rete.' : ' azioni in coda: partono da sole col ritorno della rete.');
    e.appendChild(document.createTextNode(base));
    if (ctrlNonInviate()) { var b = el('button', 'chip ct-ann', 'Annulla'); b.type = 'button'; b.addEventListener('click', ctrlAnnulla); e.appendChild(b); }   // visibile solo finche la modifica non e partita
  }
  function ctrlAnnulla() {   // toglie le modifiche non ancora inviate (quelle dentro i 1,2 secondi): i numeri tornano come prima
    var k, rit = [];
    for (k in ctrl.pend) { var p = ctrl.pend[k]; if (!p.d) continue; clearTimeout(p.t); p.d = 0; rit.push(p.r); if (!p.invio) delete ctrl.pend[k]; }
    ctrl.salvato = !Object.keys(ctrl.pend).length; rit.forEach(ctrlAgg); ctrlStato();
    if (rit.length) { vibra('tic'); toast('Modifica annullata.'); }
  }
  function ctrlGrp(r) { return (r.categoria || 'Altro') + ' › ' + (r.sotto || 'Altro'); }
  function ctrlGruppo(g) {   // titolo della sottocategoria: quanti prodotti e quanti pezzi in totale (si aggiorna ai tocchi)
    var G = ctrl.gr[g]; if (!G) return; var pz = 0; G.righe.forEach(function (r) { pz += ctrlQ(r); });
    G.n.textContent = G.righe.length + (G.righe.length === 1 ? ' prodotto · ' : ' prodotti · ') + (Math.round(pz * 100) / 100) + ' pz';
  }
  function ctrlAgg(r) {
    var u = ctrl.ui[ctrlK(r)]; if (!u) return; var q = ctrlQ(r), p = ctrl.pend[ctrlK(r)], d = p ? p.d : 0;
    u.q.textContent = String(q); u.q.setAttribute('aria-label', 'Quantità di ' + r.nome + ': ' + q + '. Tocca per scriverla'); u.meno.disabled = st.ro || q <= 0; u.piu.disabled = st.ro;
    u.riga.classList.toggle('mod', !!d); u.mod.textContent = d ? (d > 0 ? '+' : '−') + Math.abs(d) : '';
    ctrlGruppo(ctrlGrp(r));
  }
  function ctrlCambia(r, d) {   // d: differenza richiesta (+1, −1 o quella del conteggio scritto a mano)
    if (st.ro) { toast('Sola lettura: nessuna modifica.', true); return; }
    var k = ctrlK(r), p = ctrl.pend[k] || (ctrl.pend[k] = { r: r, d: 0, invio: false, t: 0 });
    var nuovo = Math.round((ctrlQ(r) + d) * 100) / 100; if (nuovo < 0) return;
    p.d = Math.round((p.d + d) * 100) / 100; ctrl.salvato = false;
    clearTimeout(p.t); p.t = setTimeout(function () { ctrlScrivi(k); }, CTRL_ATTESA);
    ctrlAgg(r); ctrlStato();
  }
  function ctrlScrivi(k) {
    var p = ctrl.pend[k]; if (!p) return Promise.resolve();
    clearTimeout(p.t); if (p.invio) return p.prom; if (!p.d) { delete ctrl.pend[k]; return Promise.resolve(); }
    var d = p.d, r = p.r; p.d = 0; p.invio = true; ctrlStato();
    p.prom = api('POST', 'api/movimento', { barcode: String(r.barcode), tipo: d > 0 ? 'Carico' : 'Scarico', location: r.luogo || 'Casa', quantita: Math.abs(d), categoria: r.categoria || '', prodotto: r.nome || '' })
      .then(function () { vibra('ok'); p.r.qta = Math.round(((p.r.qta || 0) + d) * 100) / 100; st.prod = null; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } })
      .catch(function (e) { p.d = Math.round((p.d + d) * 100) / 100; toast('Non salvato (' + (r.nome || '') + '): ' + e.message, true); })
      .then(function () {
        p.invio = false; if (!p.d) delete ctrl.pend[k]; else p.t = setTimeout(function () { ctrlScrivi(k); }, CTRL_ATTESA);
        ctrl.salvato = !Object.keys(ctrl.pend).length; ctrlAgg(p.r); ctrlStato();
      });
    return p.prom;
  }
  function ctrlSalvaTutto() { return Promise.all(Object.keys(ctrl.pend).map(ctrlScrivi)); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) ctrlSalvaTutto(); });
  (function () { var b = $('ctrl-back'); if (b) b.addEventListener('click', function () { show('imp'); }); })();
  function ctrlChips() {
    var box = $('ctrl-chips'); box.textContent = '';
    ['Tutti', 'Casa', 'Cantina', 'Sotto scorta'].forEach(function (f) {
      var b = el('button', 'chip', f); b.type = 'button'; b.setAttribute('aria-pressed', String(ctrl.luogo === f));
      b.addEventListener('click', function () { ctrl.luogo = f; ctrlChips(); renderCtrl(); });
      box.appendChild(b);
    });
  }
  function loadCtrl() {
    ctrlChips();
    if (!st.stock || !st.stock.length) { try { st.stock = conCoda(JSON.parse(localStorage.getItem('stockCache') || 'null') || []); } catch (e) { st.stock = []; } }
    if (st.stock.length) renderCtrl();
    ctrlSalvaTutto().then(function () { return api('GET', 'api/stock'); }).then(function (r) {
      r = r || []; var grezzo = JSON.stringify(r); r = conCoda(r); var nuovo = JSON.stringify(r), vecchio = JSON.stringify(st.stock || []); st.stock = r; $('sub').textContent = r.length + ' righe';
      if (nuovo !== vecchio || !$('ctrl-list').children.length) renderCtrl();
      try { localStorage.setItem('stockCache', grezzo); } catch (e) { /* spazio pieno */ }
    }).catch(function (e) { toast('Elenco non caricato: ' + e.message, true); });
  }
  function ctrlQtaManuale(r, q, u) {   // tocco sul numero: si scrive il conteggio vero, l'app calcola la differenza
    var i = document.createElement('input'); i.type = 'number'; i.inputMode = 'decimal'; i.min = '0'; i.step = 'any'; i.className = 'ct-in'; i.value = ctrlQ(r); i.setAttribute('aria-label', 'Quantità di ' + r.nome);
    var fatto = false, chiudi = function (ok) {
      if (fatto) return; fatto = true; var v = parseFloat(String(i.value).replace(',', '.'));
      if (i.parentNode) i.parentNode.replaceChild(u.q, i);
      if (ok && isFinite(v) && v >= 0) ctrlCambia(r, Math.round((v - ctrlQ(r)) * 100) / 100);
    };
    i.addEventListener('blur', function () { chiudi(true); });
    i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); chiudi(true); } else if (ev.key === 'Escape') chiudi(false); });
    q.parentNode.replaceChild(i, q); i.focus(); i.select();
  }
  function renderCtrl() {
    var qy = ($('ctrl-q').value || '').trim().toLowerCase(), box = $('ctrl-list'), gr = {}, ord = [];
    box.textContent = ''; ctrl.ui = {}; ctrl.gr = {};
    st.stock.filter(function (r) {
      if (ctrl.luogo === 'Casa' || ctrl.luogo === 'Cantina') { if (r.luogo !== ctrl.luogo) return false; }
      if (ctrl.luogo === 'Sotto scorta' && !isLow(r)) return false;
      return !qy || [r.nome, r.marca, r.categoria, r.sotto, r.tipo].join(' ').toLowerCase().indexOf(qy) >= 0;
    }).sort(function (a, b) {   // categoria, sottocategoria, poi per tipo (chi non ce l'ha in fondo) e per nome: i prodotti dello stesso tipo restano vicini
      var ta = String(a.tipo || '').trim(), tb = String(b.tipo || '').trim();
      return String(a.categoria || 'Altro').localeCompare(String(b.categoria || 'Altro'), 'it') || String(a.sotto || 'Altro').localeCompare(String(b.sotto || 'Altro'), 'it')
        || (!ta !== !tb ? (ta ? -1 : 1) : ta.localeCompare(tb, 'it')) || String(a.nome).localeCompare(String(b.nome), 'it') || String(a.luogo).localeCompare(String(b.luogo), 'it');
    }).forEach(function (r) { var c = r.categoria || 'Altro', g = ctrlGrp(r); if (!gr[c]) { gr[c] = {}; ord.push(c); } if (!gr[c][g]) gr[c][g] = []; gr[c][g].push(r); });
    if (!ord.length) { box.appendChild(el('p', 'empty', 'Nessun prodotto trovato.')); return; }
    ord.forEach(function (c) {
      var n = 0; Object.keys(gr[c]).forEach(function (g) { n += gr[c][g].length; });
      var th = el('h3', 'ct-cat'); th.appendChild(el('span', 'ct-gn', c)); th.appendChild(el('span', 'ct-gc', n + (n === 1 ? ' prodotto' : ' prodotti'))); box.appendChild(th);
      Object.keys(gr[c]).forEach(function (g) {
        var tc = el('span', 'ct-gc', ''), sh = el('h4', 'ct-sub'); sh.appendChild(el('span', 'ct-gn', g.split(' › ')[1])); sh.appendChild(tc); box.appendChild(sh); ctrl.gr[g] = { righe: gr[c][g], n: tc };
        gr[c][g].forEach(function (r) {
          var pp = ctrl.pend[ctrlK(r)]; if (pp) pp.r = r;   // l'elenco e stato ricaricato: le modifiche in attesa seguono la riga nuova
          var riga = el('div', 'ct-row'), nm = el('div', 'ct-n'), sotto = [r.marca, r.conf, ctrl.luogo === 'Casa' || ctrl.luogo === 'Cantina' ? '' : r.luogo].filter(Boolean).join(' · ');
          nm.appendChild(el('b', '', r.nome)); if (r.tipo) nm.appendChild(el('span', 'ct-tipo', r.tipo)); if (sotto) nm.appendChild(el('span', '', sotto));
          if (isLow(r)) nm.appendChild(el('span', 'ct-low', 'Sotto scorta'));
          var step = el('div', 'ct-step'), meno = el('button', 'ct-b', '−'), piu = el('button', 'ct-b', '+'), q = el('button', 'ct-q', ''), mod = el('span', 'ct-mod', '');
          meno.type = piu.type = q.type = 'button'; meno.setAttribute('aria-label', 'Togli uno: ' + r.nome); piu.setAttribute('aria-label', 'Aggiungi uno: ' + r.nome); q.setAttribute('aria-label', 'Scrivi la quantità di ' + r.nome);
          var u = { riga: riga, q: q, meno: meno, piu: piu, mod: mod }; ctrl.ui[ctrlK(r)] = u;
          meno.addEventListener('click', function () { ctrlCambia(r, -1); }); piu.addEventListener('click', function () { ctrlCambia(r, 1); });
          q.addEventListener('click', function () { if (st.ro) { toast('Sola lettura: nessuna modifica.', true); return; } ctrlQtaManuale(r, u.q, u); });
          step.appendChild(meno); step.appendChild(q); step.appendChild(piu);
          riga.appendChild(nm); riga.appendChild(mod); riga.appendChild(step); box.appendChild(riga); ctrlAgg(r);
        });
      });
    });
  }
  $('ctrl-q').addEventListener('input', function () { renderCtrl(); });

  /* ---------- elenco prodotti ---------- */
  function loadProd() {
    if (!st.prod) { try { st.prod = JSON.parse(localStorage.getItem('prodCache') || 'null'); } catch (e) { st.prod = null; } if (st.prod) renderProd(); }   // subito la copia salvata
    api('GET', 'api/prodotti').then(function (r) {
      r = r || []; var nuovo = JSON.stringify(r), vecchio = JSON.stringify(st.prod || []);
      st.prod = r; $('sub').textContent = r.length + ' prodotti';
      if (nuovo !== vecchio || !$('prodlist').children.length) renderProd();   // non ridisegna se non e cambiato nulla
      try { localStorage.setItem('prodCache', nuovo); } catch (e) { /* spazio pieno: pazienza */ }
    }).catch(function (e) { toast('Elenco non caricato: ' + e.message, true); });
  }
  var FILTRI_PROD = [['tutti', 'Tutti'], ['casa', 'In casa'], ['esauriti', 'Esauriti'], ['sotto', 'Sotto scorta']];
  var prodFiltro = 'tutti';
  var prodCat = '';
  function buildCatProd() {   // riga di categorie per isolare un solo reparto
    var box = $('prod-cat'); if (!box) return; box.textContent = '';
    var conta = {}; (st.prod || []).forEach(function (r) { var c = (r.categoria || '').trim() || 'Senza categoria'; conta[c] = (conta[c] || 0) + 1; });
    var nomi = Object.keys(conta).sort(function (x, y) { if (x === 'Senza categoria') return 1; if (y === 'Senza categoria') return -1; return x.localeCompare(y, 'it'); });
    if (prodCat && !conta[prodCat]) prodCat = '';
    [''].concat(nomi).forEach(function (c) {
      var b = el('button', 'chip', c ? c + ' ' + conta[c] : 'Tutte'); b.type = 'button'; b.setAttribute('aria-pressed', String(prodCat === c));
      b.addEventListener('click', function () { prodCat = c; prodSotto = ''; prodTipo = ''; buildCatProd(); renderProd(); });
      box.appendChild(b);
    });
  }
  var prodLuogo = '';
  function buildLuogoProd() {   // dove si trova: Casa o Cantina (si combina con gli altri filtri)
    var box = $('prod-luogo'); if (!box) return; box.textContent = '';
    [['', 'Ovunque'], ['Casa', '🏠 Casa'], ['Cantina', '🏚️ Cantina']].forEach(function (o) {
      var b = el('button', 'chip', o[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(prodLuogo === o[0]));
      b.addEventListener('click', function () { prodLuogo = o[0]; buildLuogoProd(); renderProd(); }); box.appendChild(b);
    });
  }
  var prodSotto = '', prodTipo = '';
  function vediProdotti(cat, sotto, tipo) {   // dalla scheda all'elenco prodotti filtrato
    prodCat = cat || ''; prodSotto = sotto || ''; prodTipo = tipo || ''; prodFiltro = 'tutti'; prodLuogo = '';
    $('qp2').value = ''; closeScheda(); show('prod'); buildFiltriProd(); renderProd();
  }
  function buildTipoProd() {
    var b = $('prod-tipo'); if (!b) return; b.hidden = !prodTipo; b.textContent = prodTipo ? 'Tipo: ' + prodTipo + '  ✕' : '';
  }
  function buildSottoProd() {   // seconda riga: le sottocategorie della categoria scelta
    var box = $('prod-sotto'); if (!box) return; box.textContent = '';
    box.hidden = !prodCat; if (!prodCat) { prodSotto = ''; return; }
    var conta = {}; (st.prod || []).forEach(function (r) { if (((r.categoria || '').trim() || 'Senza categoria') === prodCat) { var s = (r.sotto || '').trim() || 'Senza sottocategoria'; conta[s] = (conta[s] || 0) + 1; } });
    var nomi = Object.keys(conta).sort(function (x, y) { if (x === 'Senza sottocategoria') return 1; if (y === 'Senza sottocategoria') return -1; return x.localeCompare(y, 'it'); });
    if (prodSotto && !conta[prodSotto]) prodSotto = '';
    [''].concat(nomi).forEach(function (s) {
      var b = el('button', 'chip', s ? s + ' ' + conta[s] : 'Tutte'); b.type = 'button'; b.setAttribute('aria-pressed', String(prodSotto === s));
      b.addEventListener('click', function () { prodSotto = s; renderProd(); }); box.appendChild(b);
    });
  }
  function chiusiProd() { try { return JSON.parse(localStorage.getItem('prodChiusi') || '[]') || []; } catch (e) { return []; } }
  function salvaChiusiProd(k) { try { localStorage.setItem('prodChiusi', JSON.stringify(k)); } catch (e) { /* ok */ } }
  function buildFiltriProd() {
    var box = $('prod-flt'); box.textContent = '';
    FILTRI_PROD.forEach(function (o) {
      var b = el('button', 'chip', o[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(prodFiltro === o[0]));
      b.addEventListener('click', function () { prodFiltro = o[0]; buildFiltriProd(); renderProd(); }); box.appendChild(b);
    });
  }
  function totTipo(r) { return r.tot_tipo == null ? (r.qta || 0) : r.tot_tipo; }
  function tipoFinito(r) { return totTipo(r) <= 0; }   // il tipo e finito: compare in spesa come «finito»
  function sottoScorta(r) { return r.minima > 0 && totTipo(r) > 0 && totTipo(r) <= r.minima; }   // il tipo sta finendo: compare in spesa come «in esaurimento»
  function righePosti(r) { return (r.posti || []).map(function (p) { return p.luogo + ' ' + p.qta; }).join(' · '); }
  function renderProd() {   // una sola vista: gruppi per tipo (A-Z, "Senza tipo" in fondo), prodotti in ordine alfabetico dentro il gruppo
    var q = $('qp2').value.trim().toLowerCase(), box = $('prodlist');
    box.textContent = ''; buildCatProd(); buildSottoProd(); buildTipoProd(); buildLuogoProd();
    var list = (st.prod || []).filter(function (r) {
      if (prodCat && ((r.categoria || '').trim() || 'Senza categoria') !== prodCat) return false;
      if (prodSotto && ((r.sotto || '').trim() || 'Senza sottocategoria') !== prodSotto) return false;
      if (prodTipo && (r.tipo || '').trim().toLowerCase() !== prodTipo.toLowerCase()) return false;
      if (prodLuogo && !(r.posti || []).some(function (x) { return x.luogo === prodLuogo && x.qta > 0; })) return false;
      if (prodFiltro === 'casa' && !(r.qta > 0)) return false;
      if (prodFiltro === 'esauriti' && !(!(r.qta > 0) && tipoFinito(r))) return false;   // a zero E tipo finito (altrimenti ne hai un altro dello stesso tipo)
      if (prodFiltro === 'sotto' && !(r.qta > 0 && sottoScorta(r))) return false;
      return !q || [r.nome, r.marca, r.conf, r.categoria, r.sotto, r.tipo, String(r.barcode)].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var pezzi = 0, sotto = 0; list.forEach(function (r) { pezzi += r.qta || 0; if (r.qta > 0 && sottoScorta(r)) sotto++; });
    $('prod-sum').textContent = list.length + ' prodotti · ' + pezzi + ' pezzi in casa' + (sotto ? ' · ' + sotto + ' sotto scorta' : '');
    if (!list.length) { box.appendChild(el('p', 'empty', 'Nessun prodotto trovato.')); return; }
    var gruppi = {}, chiavi = [];
    list.forEach(function (r) { var k = (r.tipo || '').trim() || 'Senza tipo'; if (!gruppi[k]) { gruppi[k] = []; chiavi.push(k); } gruppi[k].push(r); });
    var ordP = ordineAttivo();
    chiavi.sort(function (x, y) { if (ordP !== 'nome') return cmpOrd(migliore(gruppi[x], ordP), migliore(gruppi[y], ordP), ordP) || x.localeCompare(y, 'it'); if (x === 'Senza tipo') return 1; if (y === 'Senza tipo') return -1; return x.localeCompare(y, 'it'); });
    if (ordP !== 'nome') chiavi.forEach(function (k) { gruppi[k].sort(function (a, b) { return cmpOrd(a, b, ordP) || String(a.nome).localeCompare(String(b.nome), 'it'); }); });
    var chiusi = chiusiProd(), frag = document.createDocumentFragment();
    chiavi.forEach(function (k) {
      var id = 'tipo:' + k, d = el('details', 'g'); d.open = !!q || chiusi.indexOf(id) < 0; d.dataset.k = id;
      var tot = 0; gruppi[k].forEach(function (r) { tot += r.qta || 0; });
      var sm = el('summary', ''); sm.appendChild(el('span', 'gn', k));
      var cn = el('span', 'gc', ''); cn.appendChild(el('b', '', tot + ' pz')); cn.appendChild(document.createTextNode(' · ' + gruppi[k].length + (gruppi[k].length === 1 ? ' prodotto' : ' prodotti'))); sm.appendChild(cn);
      d.appendChild(sm);
      d.addEventListener('toggle', function () { if (q) return; var c = chiusiProd().filter(function (x) { return x !== id; }); if (!d.open) c.push(id); salvaChiusiProd(c); });
      var lst = el('div', 'rg-lista'); lst.setAttribute('role', 'list'); lst.setAttribute('aria-label', k);
      gruppi[k].forEach(function (r) {
        var it = el('div', 'item pr'), n = el('div', 'n'), th = el('div', 'th');
        if (r.img) thumbLazy(th, r.img);
        it.appendChild(th); it.tabIndex = 0; it.setAttribute('role', 'button');
        n.appendChild(el('b', '', r.nome));
        var l2 = [[r.marca, r.conf].filter(Boolean).join(' · '), righePosti(r)].filter(Boolean).join('  ·  ');
        if (l2) n.appendChild(el('span', 'm1', l2));
        var cs = [r.categoria, r.sotto].filter(Boolean).join(' › '); if (cs) n.appendChild(el('span', 'm2', cs));
        it.appendChild(n);
        var zero = !r.qta && tipoFinito(r), low = !!r.qta && sottoScorta(r), q2 = el('div', 'qp ' + (zero ? 'zero' : low ? 'low' : 'ok'));
        q2.appendChild(el('b', '', String(r.qta || 0))); q2.appendChild(el('small', '', 'pz'));
        if ((zero || low) && (low ? r.minima > 0 : true)) q2.appendChild(el('i', '', 'da comprare'));
        it.appendChild(q2);
        it.setAttribute('aria-label', 'Apri la scheda di ' + r.nome + ', ' + (r.qta || 0) + (r.qta === 1 ? ' pezzo' : ' pezzi') + ', ' + (zero ? 'esaurito, da comprare' : low ? 'sotto scorta, da comprare' : 'ok'));
        (function (bc) { it.addEventListener('click', function () { openScheda(bc); }); it.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openScheda(bc); } }); })(r.barcode);
        voceRiga(lst, swipeRiga(it, { right: { label: '+1 Carico', ok: function () { return !st.ro; }, fn: function () { movRapidoProd('Carico', r); } },
                                      left: { label: '−1 Scarico', ok: function () { return !st.ro && r.qta > 0; }, fn: function () { movRapidoProd('Scarico', r); } } }), r.nome,
          function () { movRapidoProd('Carico', r); }, function () { movRapidoProd('Scarico', r); });
      });
      d.appendChild(lst); frag.appendChild(d);
    });
    box.appendChild(frag);
  }
  function tuttiProd(apri) {
    var tutti = [];
    document.querySelectorAll('#prodlist details.g').forEach(function (d) { d.open = apri; if (!apri) tutti.push(d.dataset.k); });
    salvaChiusiProd(apri ? [] : tutti);
  }

  /* ---------- campi condivisi: categoria > sottocategoria, tipo ---------- */
  function ensureRef() {
    var a = st.cats ? Promise.resolve() : api('GET', 'api/categorie').then(function (c) { st.cats = c || []; }).catch(function () { st.cats = []; });
    var b = st.tipi ? Promise.resolve() : api('GET', 'api/tipi').then(function (t) { st.tipi = t || []; }).catch(function () { st.tipi = []; });
    return Promise.all([a, b]);
  }
  function campoTesto(box, label, val) {
    var w = el('label', 'fld'); w.appendChild(el('span', '', label));
    var i = el('input'); i.type = 'text'; i.value = val || ''; i.setAttribute('aria-label', label); w.appendChild(i); box.appendChild(w); return i;
  }
  function campiCatSot(box, cat0, sot0, tipo0) {   // ritorna {cat, sot, tipo}
    var wc = el('label', 'fld'); wc.appendChild(el('span', '', 'Categoria'));
    var cat = el('select'); cat.setAttribute('aria-label', 'Categoria'); wc.appendChild(cat);
    var ws = el('label', 'fld'); ws.appendChild(el('span', '', 'Sottocategoria'));
    var sot = el('select'); sot.setAttribute('aria-label', 'Sottocategoria'); ws.appendChild(sot);
    var o0 = el('option', '', 'Scegli la categoria'); o0.value = ''; cat.appendChild(o0);
    (st.cats || []).forEach(function (c) { var o = el('option', '', c.categoria); o.value = c.categoria; cat.appendChild(o); });
    function fill() {
      sot.textContent = '';
      var c = (st.cats || []).filter(function (x) { return x.categoria === cat.value; })[0];
      var o = el('option', '', cat.value ? 'Scegli la sottocategoria' : 'Scegli prima la categoria'); o.value = ''; sot.appendChild(o);
      ((c && c.sottocategorie) || []).forEach(function (s) { var p = el('option', '', s); p.value = s; sot.appendChild(p); });
    }
    cat.addEventListener('change', fill);
    cat.value = cat0 || ''; fill(); sot.value = sot0 || '';
    box.appendChild(wc); box.appendChild(ws);
    var tipo = campoTesto(box, 'Tipo', tipo0); tipo.setAttribute('list', 'tipi-dl');
    var dl = $('tipi-dl') || el('datalist'); dl.id = 'tipi-dl'; dl.textContent = '';
    function filtraTipi() {   // suggerimenti del tipo: quelli dei prodotti della stessa sottocategoria/categoria (se ce ne sono), altrimenti tutti
      dl.textContent = '';
      var v = {}, c = {};
      (st.prod || []).forEach(function (r) { var t = (r.tipo || '').trim().toLowerCase(); if (t && r.categoria === cat.value) { c[t] = 1; if (r.sotto === sot.value) v[t] = 1; } });
      var f = Object.keys(v).length ? v : Object.keys(c).length ? c : null;
      (st.tipi || []).filter(function (x) { return !f || f[x.toLowerCase()]; }).forEach(function (x) { var o = el('option'); o.value = x; dl.appendChild(o); });
    }
    box.appendChild(dl); filtraTipi();
    cat.addEventListener('change', filtraTipi); sot.addEventListener('change', filtraTipi);
    return { cat: cat, sot: sot, tipo: tipo, fill: fill };
  }
  function azzeraCache() { st.stock = []; st.prod = null; try { localStorage.removeItem('prodCache'); localStorage.removeItem('stockCache'); } catch (e) { /* ok */ } }


  /* ---------- scorrimenti laterali (swipe) sulle righe ---------- */
  /* Swipe sulle righe, definiti dall'utente. Ogni pagina ha la sua definizione (azione a destra e a sinistra:
     { label, fn, ok?, prima?, conferma? }) nel punto in cui costruisce le righe, passata a swipeRiga().
     ok = l'azione e disponibile; prima = controllo prima dell'annulla (false = ferma); conferma = testo dell'annulla di 5 secondi,
     la scrittura sul foglio parte solo allo scadere. Ogni gesto ha anche un pulsante equivalente. */
  var SWIPE_RIGHE = { attivo: true };
  function swipeRiga(row, def) { return SWIPE_RIGHE.attivo ? swipeWrap(row, def) : row; }
  var SW_APRI = 92;   // larghezza dell'area azione quando la riga resta aperta (stile Apple Music)
  var swAperta = null, ultimoTouch = 0, swCont = { touchstart: 0, touchmove: 0, mousedown: 0, pointerdown: 0, wheel: 0 };
  function swGlobali() {   // una volta sola: un tocco fuori dalla riga aperta, o uno scroll, la richiude; contatori per la diagnostica
    if (swGlobali.fatto) return; swGlobali.fatto = true;
    Object.keys(swCont).forEach(function (n) { document.addEventListener(n, function () { swCont[n]++; }, { capture: true, passive: true }); });
    ['touchstart', 'mousedown'].forEach(function (n) {
      document.addEventListener(n, function (e) {
        if (n === 'mousedown' && Date.now() - ultimoTouch < 800) return;
        if (swAperta && !swAperta.wrap.contains(e.target)) swAperta.chiudi();
      }, { capture: true, passive: true });
    });
    window.addEventListener('scroll', function () { if (swAperta) swAperta.chiudi(); }, true);
  }
  function swEsegui(d) { if (!d) return; if (d.prima && d.prima() === false) return; if (d.conferma) conAnnulla(d.conferma, d.fn); else d.fn(); }
  function swipeWrap(row, o) {   // o.right / o.left = { label, fn, ok?, prima?, conferma? }; restituisce l'elemento da inserire al posto della riga
    swGlobali();
    var wrap = el('div', 'sw'), bg = el('div', 'sw-bg');
    function mk(lato) {
      var d = o[lato], b = el('button', 'sw-act ' + (lato === 'right' ? 'sw-r' : 'sw-l') + (d && /rifiut|scart/i.test(d.label) ? ' bad' : ''), d ? d.label : '');
      b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); return b;
    }
    var bR = mk('right'), bL = mk('left');
    bg.appendChild(bR); bg.appendChild(bL);
    if (row.classList.contains('card')) wrap.classList.add('sw-card');
    row.classList.add('sw-fg'); wrap.appendChild(bg); wrap.appendChild(row);
    var x = 0, aperto = 0, att = false, drag = false, deciso = false, orizz = false, base = 0, x0 = 0, y0 = 0, traccia = [], blocca = 0, wacc = 0, wt = null;
    var api = { wrap: wrap, chiudi: function () { aperto = 0; applica(0, true); if (swAperta === api) swAperta = null; } };
    function azione(lato) { var d = o[lato]; return d && (!d.ok || d.ok()) ? d : null; }
    function largo() { return row.offsetWidth || 320; }
    function applica(v, anim) {
      x = v;
      row.style.transition = anim ? '' : 'none';
      row.style.transform = v ? 'translate3d(' + v + 'px,0,0)' : '';
      wrap.classList.toggle('mostra-r', v > 0); wrap.classList.toggle('mostra-l', v < 0);
      bR.style.width = Math.max(SW_APRI, v) + 'px'; bL.style.width = Math.max(SW_APRI, -v) + 'px';
      bR.setAttribute('aria-hidden', v > 0 ? 'false' : 'true'); bL.setAttribute('aria-hidden', v < 0 ? 'false' : 'true');
      bR.tabIndex = v > 0 ? 0 : -1; bL.tabIndex = v < 0 ? 0 : -1;
      wrap.classList.toggle('pronto', Math.abs(v) >= largo() * 0.6 && !!azione(v > 0 ? 'right' : 'left'));
    }
    function apri(lato) { aperto = lato === 'right' ? 1 : -1; applica(aperto * SW_APRI, true); swAperta = api; }
    function lancia(lato, d) {   // swipe lungo: la riga esce, poi parte l'azione
      applica((lato === 'right' ? 1 : -1) * largo(), true);
      setTimeout(function () { swEsegui(d); api.chiudi(); }, 170);
    }
    function inizio(cx, cy, target) {
      if (target && target.closest && target.closest('input,button,a,select,textarea,label')) return false;
      if (swAperta && swAperta !== api) swAperta.chiudi();
      x0 = cx; y0 = cy; base = x; deciso = false; orizz = false; drag = false; traccia = [[Date.now(), cx]];
      return true;
    }
    function muovi(cx, cy, ev) {
      var mx = cx - x0, my = cy - y0;
      if (!deciso) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        deciso = true; orizz = Math.abs(mx) > Math.abs(my) * 1.2;   // gesto prevalentemente orizzontale: altrimenti e scroll verticale
        if (!orizz) { att = false; return; }
        drag = true; row.classList.add('drag');
      }
      if (!orizz) return;
      if (ev && ev.cancelable) ev.preventDefault();
      var v = base + mx, d = azione(v > 0 ? 'right' : 'left'), max = largo() * 0.92;
      v = d ? Math.max(-max, Math.min(max, v)) : Math.max(-14, Math.min(14, v / 6));   // senza azione disponibile: solo un cenno
      traccia.push([Date.now(), cx]); if (traccia.length > 6) traccia.shift();
      applica(v, false);
    }
    function fine(annullato) {
      if (!att) return; att = false;
      if (!drag) return;   // tocco semplice
      drag = false; row.classList.remove('drag'); blocca = Date.now();
      if (annullato) { if (aperto) applica(aperto * SW_APRI, true); else applica(0, true); return; }
      var n = traccia.length, vel = n > 1 ? (traccia[n - 1][1] - traccia[0][1]) / Math.max(1, traccia[n - 1][0] - traccia[0][0]) : 0;   // px/ms
      var proj = x + vel * 70, lato = proj > 0 ? 'right' : 'left', d = azione(lato), w = largo();
      if (d && Math.abs(x) >= w * 0.6) { lancia(lato, d); return; }   // swipe lungo: solo se la riga e davvero arrivata oltre il 60%
      if (d && Math.abs(proj) >= Math.min(w * 0.25, 80)) { apri(lato); return; }
      api.chiudi();
    }
    // tocco (iPhone / iPad)
    row.addEventListener('touchstart', function (e) { ultimoTouch = Date.now(); att = e.touches.length === 1 && inizio(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { passive: true });
    row.addEventListener('touchmove', function (e) { ultimoTouch = Date.now(); if (att && e.touches[0]) muovi(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    row.addEventListener('touchend', function (e) { ultimoTouch = Date.now(); if (att && drag && e.cancelable) e.preventDefault(); fine(false); }, { passive: false });
    row.addEventListener('touchcancel', function () { ultimoTouch = Date.now(); fine(true); }, { passive: true });
    // mouse (Mac): mousedown sulla riga, poi move/up sul documento
    function mm(e) { muovi(e.clientX, e.clientY, e); }
    function mu() { document.removeEventListener('mousemove', mm, true); document.removeEventListener('mouseup', mu, true); fine(false); }
    row.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || Date.now() - ultimoTouch < 800) return;
      att = inizio(e.clientX, e.clientY, e.target); if (!att) return;
      document.addEventListener('mousemove', mm, true); document.addEventListener('mouseup', mu, true);
    });
    row.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // trackpad (Mac): scorrimento orizzontale a due dita, come in Mail
    row.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.2 || Math.abs(e.deltaX) < 2) return;
      e.preventDefault(); swChiudiAltre();
      if (!att) { att = true; drag = true; orizz = true; deciso = true; base = x; wacc = 0; traccia = [[Date.now(), 0]]; row.classList.add('drag'); }
      wacc -= e.deltaX; var d = azione((base + wacc) > 0 ? 'right' : 'left'), max = largo() * 0.92, v = base + wacc;
      v = d ? Math.max(-max, Math.min(max, v)) : Math.max(-14, Math.min(14, v / 6));
      traccia.push([Date.now(), wacc]); if (traccia.length > 6) traccia.shift(); applica(v, false);
      clearTimeout(wt); wt = setTimeout(function () { fine(false); }, 140);
    }, { passive: false });
    function swChiudiAltre() { if (swAperta && swAperta !== api) swAperta.chiudi(); }
    // i pulsanti dietro la riga
    bR.addEventListener('click', function () { var d = azione('right'); api.chiudi(); swEsegui(d); });
    bL.addEventListener('click', function () { var d = azione('left'); api.chiudi(); swEsegui(d); });
    // un tocco sulla riga aperta la richiude (senza aprire la scheda); dopo un trascinamento il rilascio non vale come tocco
    row.addEventListener('click', function (e) {
      if (!e.isTrusted) return;
      if (Date.now() - blocca < 400) { e.stopPropagation(); e.preventDefault(); return; }
      if (aperto) { e.stopPropagation(); e.preventDefault(); api.chiudi(); }
    }, true);
    return wrap;
  }
  var undoT = null, undoFn = null;
  function conAnnulla(msg, fn) {   // azione con 5 secondi per annullare: la scrittura sul foglio parte solo se non si annulla
    if (undoFn) { clearTimeout(undoT); var prima = undoFn; undoFn = null; prima(); }
    var box = $('undo'); box.textContent = ''; box.appendChild(el('span', '', msg));
    var b = el('button', '', 'Annulla'); b.type = 'button'; box.appendChild(b); box.hidden = false;
    undoFn = fn;
    undoT = setTimeout(function () { box.hidden = true; var f = undoFn; undoFn = null; if (f) f(); }, 5000);
    b.addEventListener('click', function () { clearTimeout(undoT); undoFn = null; box.hidden = true; vibra('tic'); toast('Annullato.'); });
  }


  document.addEventListener('visibilitychange', function () { if (document.hidden && undoFn) { clearTimeout(undoT); var f = undoFn; undoFn = null; $('undo').hidden = true; f(); } });   // l'app va in secondo piano: meglio scrivere subito che perdere l'azione
  function scegli(titolo, voci, cb) {   // piccolo menu per scegliere una voce (es. in quale posizione scaricare)
    var vecchio = document.getElementById('pick'); if (vecchio) vecchio.remove();
    var bg = el('div', ''); bg.id = 'pick'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'pick-tit');
    var box = el('div', 'pk'), ht = el('h3', '', titolo); ht.id = 'pick-tit'; box.appendChild(ht);
    function chiudi() { bg.remove(); }
    voci.forEach(function (v) { var b = el('button', 'btn', v.label); b.type = 'button'; b.addEventListener('click', function () { chiudi(); cb(v.valore); }); box.appendChild(b); });
    var x = el('button', 'btn ghost', 'Chiudi'); x.type = 'button'; x.addEventListener('click', chiudi); box.appendChild(x);
    bg.addEventListener('click', function (e) { if (e.target === bg) chiudi(); });
    bg.appendChild(box); document.body.appendChild(bg); var p = box.querySelector('button'); if (p) p.focus();
  }
  function scriviMov(tipo, r) {   // Carico/Scarico di 1 sulla riga di stock r {barcode, luogo, categoria, nome}
    return api('POST', 'api/movimento', { barcode: String(r.barcode), tipo: tipo, location: r.luogo || 'Casa', quantita: 1, categoria: r.categoria || '', prodotto: r.nome || '' })
      .then(function (esito) {
        vibra('ok');
        if (esito && esito.in_coda) { toast(MSG_CODA); return; }
        azzeraCache(); toast((tipo === 'Carico' ? 'Caricato 1' : 'Scaricato 1') + (r.nome ? ' · ' + r.nome : '') + '.'); if (st.tab === 'stock') loadStock(); else if (st.tab === 'prod') loadProd(); })
      .catch(function (e) { toast('Non riuscito: ' + e.message, true); });
  }
  function movRapidoStock(tipo, r) {   // riga di stock nota: 5 secondi per annullare, poi scrive
    if (st.ro) { toast('Sola lettura: nessuna modifica.', true); return; }
    if (tipo === 'Scarico' && !(r.qta > 0)) { toast('Giacenza a zero: niente da scaricare.', true); return; }
    conAnnulla((tipo === 'Carico' ? 'Carico 1 · ' : 'Scarico 1 · ') + r.nome + (r.luogo ? ' (' + [r.luogo, r.categoria].filter(Boolean).join(' · ') + ')' : '') + '…', function () { scriviMov(tipo, r); });
  }
  function movRapidoProd(tipo, p) {   // elenco prodotti: usa la riga di stock principale; se ce ne sono piu di una chiede quale
    if (st.ro) { toast('Sola lettura: nessuna modifica.', true); return; }
    if (tipo === 'Scarico' && !(p.qta > 0)) { toast('Giacenza a zero: niente da scaricare.', true); return; }
    api('GET', 'api/scheda/' + p.barcode).then(function (sc) {
      var righe = (sc.giacenze || []).filter(function (x) { return tipo === 'Carico' || x.qta > 0; })
        .map(function (x) { return { barcode: p.barcode, nome: p.nome, luogo: x.luogo, categoria: x.categoria, qta: x.qta }; });
      if (!righe.length) righe = [{ barcode: p.barcode, nome: p.nome, luogo: 'Casa', categoria: p.categoria || '', qta: 0 }];   // mai stato in giacenza: carico a Casa
      if (righe.length === 1) { movRapidoStock(tipo, righe[0]); return; }
      scegli((tipo === 'Carico' ? 'Carica 1 dove?' : 'Scarica 1 da dove?') + ' ' + p.nome, righe.map(function (x) { return { label: [x.luogo, x.categoria].filter(Boolean).join(' · ') + ' — ' + x.qta, valore: x }; }),
        function (x) { movRapidoStock(tipo, x); });
    }).catch(function (e) { toast('Non riuscito: ' + e.message, true); });
  }
  function bottoniRapidi(riga, onMeno, onPiu, dis) {   // pulsanti equivalenti ai due scorrimenti
    var w = el('div', 'rapidi'), m = el('button', 'rp', '−1'), p = el('button', 'rp', '+1');
    m.type = p.type = 'button'; m.title = 'Scarica 1'; p.title = 'Carica 1'; m.setAttribute('aria-label', 'Scarica 1: ' + riga.nome); p.setAttribute('aria-label', 'Carica 1: ' + riga.nome);
    m.disabled = !!dis || !(riga.qta > 0); p.disabled = !!dis;
    m.addEventListener('click', function (e) { e.stopPropagation(); onMeno(); }); p.addEventListener('click', function (e) { e.stopPropagation(); onPiu(); });
    m.addEventListener('keydown', function (e) { e.stopPropagation(); }); p.addEventListener('keydown', function (e) { e.stopPropagation(); });
    w.appendChild(m); w.appendChild(p); return w;
  }

  /* ---------- spesa ---------- */
  function carrello() { try { return JSON.parse(localStorage.getItem('carrello') || '{}') || {}; } catch (e) { return {}; } }
  function salvaCarrello(c) { try { localStorage.setItem('carrello', JSON.stringify(c)); } catch (e) { /* ok */ } }
  function loadSpesa() {
    api('GET', 'api/spesa').then(function (s) { renderSpesa(s || { voci: [] }); })
      .catch(function (e) { toast('Spesa non caricata: ' + e.message, true); });
  }
  var spFiltro = 'Tutti';
  function listaIOS(voci) {   // tutte le voci da comprare e non ancora nel carrello, una per riga
    var car = carrello(), righe = voci.filter(function (v) { return !car[v.tipo]; }).map(function (v) { return v.tipo; });
    if (!righe.length) { toast('Niente da aggiungere: tutto è già nel carrello.'); return; }
    var testo = righe.join('\n');
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    function ripiego() {
      if (navigator.share) { navigator.share({ title: 'Lista della spesa', text: testo }).catch(function () { /* annullato */ }); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(testo).then(function () { toast('Elenco copiato: incollalo in Promemoria.'); }, function () { toast('Non riesco a copiare l\'elenco.', true); }); return; }
      toast('Il dispositivo non permette di condividere l\'elenco.', true);
    }
    if (!ios) { ripiego(); return; }
    var a2 = document.createElement('a'); a2.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(st.shortcut || 'Spesa AppSheet') + '&input=text&text=' + encodeURIComponent(testo);
    a2.target = '_top'; a2.rel = 'noopener'; document.body.appendChild(a2); a2.click(); document.body.removeChild(a2);
    toast('Aggiungo ' + righe.length + (righe.length === 1 ? ' voce' : ' voci') + ' ai Promemoria…');
  }
  function oggi() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function nascosteOggi() { try { var o = JSON.parse(localStorage.getItem('spesaNascoste') || 'null'); return (o && o.g === oggi() && Array.isArray(o.t)) ? o.t : []; } catch (e) { return []; } }
  function salvaNascoste(t) { try { localStorage.setItem('spesaNascoste', JSON.stringify({ g: oggi(), t: t })); } catch (e) { /* ok */ } }
  function chiusiSpesa() { try { return JSON.parse(localStorage.getItem('spesaChiusi') || '[]') || []; } catch (e) { return []; } }
  function sezionePresto(box, presto) {   // non ancora in lista, ma al ritmo degli ultimi consumi finisce a breve
    if (!presto || !presto.length) return;
    var d = el('section', 'sp-presto'); d.appendChild(el('h3', '', 'Finiranno presto'));
    presto.forEach(function (v) {
      var r = el('div', 'sp-pr'); r.appendChild(el('b', '', v.tipo));
      r.appendChild(el('span', '', (v.giorni < 1 ? 'entro domani' : v.giorni === 1 ? 'tra circa 1 giorno' : 'tra circa ' + v.giorni + ' giorni') + ' · ne hai ' + v.giacenza));
      d.appendChild(r);
    });
    d.appendChild(el('p', 'note', 'Stima dagli scarichi degli ultimi 90 giorni.'));
    box.appendChild(d);
  }
  function renderSpesa(s) {
    var box = $('spesa-list'), top = $('spesa-top'), car = carrello(); box.textContent = ''; top.textContent = '';
    var tutte = s.voci || [], nasc = nascosteOggi();
    var voci = tutte.filter(function (v) { return nasc.indexOf(v.tipo) < 0; });
    s = Object.assign({}, s, { voci: voci, finiti: voci.filter(function (v) { return v.stato === 'FINITO'; }).length, in_esaurimento: voci.filter(function (v) { return v.stato !== 'FINITO'; }).length });
    var nCar = voci.filter(function (v) { return car[v.tipo]; }).length, nDa = voci.length - nCar;
    $('sub').textContent = voci.length ? nDa + ' da comprare' + (nCar ? ' · ' + nCar + ' nel carrello' : '') : 'Niente da comprare';
    if ($('spesa-stato')) $('spesa-stato').textContent = $('sub').textContent;   // contatore annunciato da VoiceOver
    setStk();
    var nNasc = tutte.length - voci.length;
    function ripristina() {
      if (!nNasc) return null;
      var b = el('button', 'btn ghost sp-ripr', 'Rimetti in lista le ' + nNasc + ' tolte oggi'); b.type = 'button';
      b.addEventListener('click', function () { salvaNascoste([]); renderSpesa(Object.assign({}, s, { voci: tutte })); loadSpesa(); }); return b;
    }
    if (!voci.length) { box.appendChild(el('p', 'empty', nNasc ? 'Hai tolto tutto dalla lista per oggi.' : 'Scorte a posto: niente da comprare.')); var rp0 = ripristina(); if (rp0) box.appendChild(rp0); sezionePresto(box, s.presto); return; }
    var ch = el('div', 'chips'); ch.setAttribute('role', 'group'); ch.setAttribute('aria-label', 'Filtro');
    [['Tutti', voci.length], ['Finiti', s.finiti || 0], ['In esaurimento', s.in_esaurimento || 0]].forEach(function (f) {
      var b = el('button', 'chip', f[0] + ' ' + f[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(spFiltro === f[0]));
      b.addEventListener('click', function () { spFiltro = f[0]; renderSpesa(s); }); ch.appendChild(b);
    });
    top.appendChild(ch);
    var ios = el('button', 'btn ghost sp-ios', 'Aggiungi alla lista della spesa di iOS'); ios.type = 'button';
    ios.addEventListener('click', function () { listaIOS(voci); });
    box.appendChild(ios);
    box.appendChild(el('div', 'note sp-nota', 'Manda a Promemoria le voci non ancora nel carrello, tramite il comando rapido «' + (st.shortcut || 'Spesa AppSheet') + '».'));
    setStk();
    var gruppi = {}, ordine = [];
    voci.filter(function (v) { return spFiltro === 'Tutti' || (spFiltro === 'Finiti') === (v.stato === 'FINITO'); }).forEach(function (v) {
      var k = v.categoria || 'Altro'; if (!gruppi[k]) { gruppi[k] = []; ordine.push(k); } gruppi[k].push(v);
    });
    var chiusi = chiusiSpesa();
    ordine.forEach(function (g) {
      var d = el('details', 'g'); d.open = chiusi.indexOf(g) < 0;
      d.appendChild(el('summary', '', g + ' (' + gruppi[g].length + ')'));
      var lst = el('div', 'sp-list'); lst.setAttribute('role', 'list'); lst.setAttribute('aria-label', g); d.appendChild(lst);
      d.addEventListener('toggle', function () { var k = chiusiSpesa().filter(function (x) { return x !== g; }); if (!d.open) k.push(g); try { localStorage.setItem('spesaChiusi', JSON.stringify(k)); } catch (e) { /* ok */ } });
      gruppi[g].forEach(function (v) {
        var fin = v.stato === 'FINITO', row = el('div', 'sp-row' + (car[v.tipo] ? ' done' : ''));
        var lab = el('label', 'sp-chk'); var chk = el('input'); chk.type = 'checkbox'; chk.checked = !!car[v.tipo]; chk.setAttribute('aria-label', 'Nel carrello: ' + v.tipo);
        chk.addEventListener('change', function () { var k = carrello(); if (chk.checked) k[v.tipo] = 1; else delete k[v.tipo]; salvaCarrello(k); renderSpesa(s); });
        lab.appendChild(chk); row.appendChild(lab);
        var th = el('div', 'th'); if (v.immagine) thumbLazy(th, v.immagine); row.appendChild(th);
        var n = el('div', 'n'); n.appendChild(el('b', '', v.tipo)); if (v.sottocategoria) n.appendChild(el('span', '', v.sottocategoria)); row.appendChild(n);
        var q = el('span', 'sp-q ' + (fin ? 'zero' : 'low')); q.title = (fin ? 'Finito' : 'In esaurimento') + ' · ' + (v.dettaglio || '');
        q.appendChild(el('span', '', v.giacenza + ' / ' + v.minima)); q.firstChild.setAttribute('aria-hidden', 'true');
        q.appendChild(el('span', 'sr', (fin ? 'Finito' : 'In esaurimento') + ': ne hai ' + v.giacenza + ', il minimo è ' + v.minima)); row.appendChild(q);
        var ok = el('button', 'sp-plus', '+1'); ok.type = 'button'; ok.title = 'Comprato +1: lo carica a Casa'; ok.setAttribute('aria-label', 'Comprato, carica 1 a Casa: ' + v.tipo);
        ok.disabled = st.ro || !v.barcode;
        ok.addEventListener('click', function () {
          ok.disabled = true;
          api('POST', 'api/movimento', { barcode: String(v.barcode), tipo: 'Carico', location: 'Casa', quantita: 1, prodotto: v.prodotto || '' }).then(function (esito) {
            vibra('ok'); if (esito && esito.in_coda) { toast(MSG_CODA); return; }
            var k = carrello(); delete k[v.tipo]; salvaCarrello(k); azzeraCache(); toast('Caricato 1 a Casa.'); loadSpesa();
          }).catch(function (e) { ok.disabled = false; toast('Non riuscito: ' + e.message, true); });
        });
        row.appendChild(ok);
        var x = el('button', 'sp-x', '✕'); x.type = 'button'; x.title = 'Togli dalla lista per oggi'; x.setAttribute('aria-label', 'Togli dalla lista per oggi: ' + v.tipo);
        function togli() { var n = nascosteOggi(); if (n.indexOf(v.tipo) < 0) n.push(v.tipo); salvaNascoste(n); toast('«' + v.tipo + '» tolto dalla lista per oggi.'); renderSpesa(s); }
        x.addEventListener('click', togli); row.appendChild(x);
        var it = swipeRiga(row, { right: { label: '+1 Comprato', ok: function () { return !ok.disabled; }, fn: function () { ok.click(); } },
                                  left: { label: 'Togli per oggi', fn: togli } });
        it.setAttribute('role', 'listitem'); lst.appendChild(it);   // le azioni dello scorrimento restano anche come pulsanti veri (+1, ×) nella riga
      });
      box.appendChild(d);
    });
    if (!ordine.length) box.appendChild(el('p', 'empty', 'Nessuna voce in questo filtro.'));
    var rp = ripristina(); if (rp) box.appendChild(rp);
    sezionePresto(box, s.presto);
  }

  /* ---------- condividi su Open Food Facts ---------- */
  var offTimer, OFF_FLT = 'Tutti', OFF_PRJ = 'Tutti', OFF_NASC = false;
  var OFF_NUTRI = [['energia_kcal', 'Energia (kcal)'], ['grassi', 'Grassi (g)'], ['saturi', 'di cui saturi (g)'], ['carboidrati', 'Carboidrati (g)'], ['zuccheri', 'di cui zuccheri (g)'], ['fibre', 'Fibre (g)'], ['proteine', 'Proteine (g)'], ['sale', 'Sale (g)']];
  function offFoto(th, p) { if (p.foto) { var im = document.createElement('img'); im.alt = ''; im.src = './api/off/foto/' + encodeURIComponent(p.barcode) + '?t=' + Date.now(); th.appendChild(im); } else if (p.immagine) thumb(th, p.immagine); }
  function loadOff() {
    var box = $('off'); clearTimeout(offTimer);
    Promise.all([api('GET', 'api/off'), api('GET', 'api/off/lista')]).then(function (r) {
      var s = r[0], lista = r[1] || [], sel = {}, righe = {};
      box.textContent = '';
      var pronto = function (p) { return !(p.manca || []).length; };
      var testa = el('div', 'card');
      testa.appendChild(el('h2', '', lista.length + (lista.length === 1 ? ' prodotto' : ' prodotti') + ' da condividere'));
      testa.appendChild(el('p', 'm', 'Non sono ancora su Open Food Facts. Tocca il nome per vedere e correggere cosa invierò; l\'app completa i dati partendo dal codice a barre.'));
      var np = lista.filter(pronto).length;
      var cntOff = el('p', 'm', np + ' pronti · ' + (lista.length - np) + ' da completare · inviati ' + s.inviati + ' · non proposti ' + s.ignorati + (s.rimandati ? ' · rimandati ' + s.rimandati : '')); cntOff.setAttribute('role', 'status'); testa.appendChild(cntOff);
      if (s.in_corso) testa.appendChild(el('p', 'note', 'Sto controllando i codici nuovi… ' + s.controllati + ' di ' + s.totale));
      if (!s.configurato) testa.appendChild(el('p', 'note warn', 'Per inviare servono utente e password di Open Food Facts nelle opzioni dell\'app (off_utente, off_password).'));
      if (s.sola_lettura) testa.appendChild(el('p', 'note warn', 'Sola lettura attiva: l\'invio è disattivato.'));
      function gruppoFiltro(etichetta, voci, get, set) {   // due gruppi separati: lo stato e il sito; i filtri si sommano
        var g = el('div', 'chips'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', etichetta);
        voci.forEach(function (f) {
          var c = el('button', 'chip', f[1]); c.type = 'button'; c.setAttribute('aria-pressed', String(get() === f[0]));
          c.addEventListener('click', function () { set(f[0]); Array.prototype.forEach.call(g.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); c.setAttribute('aria-pressed', 'true'); applica(); });
          g.appendChild(c);
        });
        return g;
      }
      var nomiP = {}; lista.forEach(function (p) { nomiP[p.progetto] = p.progetto_nome; });
      if (lista.length) {
        testa.appendChild(gruppoFiltro('Stato', [['Tutti', 'Tutti'], ['Pronti', 'Pronti'], ['Da completare', 'Da completare']], function () { return OFF_FLT; }, function (v) { OFF_FLT = v; }));
        if (Object.keys(nomiP).length > 1) testa.appendChild(gruppoFiltro('Sito', [['Tutti', 'Tutti i siti']].concat(Object.keys(nomiP).map(function (k) { return [k, nomiP[k]]; })), function () { return OFF_PRJ; }, function (v) { OFF_PRJ = v; }));
      }
      var ctl = el('button', 'btn', s.in_corso ? 'Controllo in corso…' : 'Controlla e completa ora'); ctl.type = 'button'; ctl.disabled = !!s.in_corso || !!s.sola_lettura;
      ctl.addEventListener('click', function () { ctl.disabled = true; api('POST', 'api/off/controlla').then(function () { toast('Controllo avviato.'); setTimeout(loadOff, 1500); }).catch(function (e) { toast('Non avviato: ' + e.message, true); ctl.disabled = false; }); });
      testa.appendChild(ctl); box.appendChild(testa);
      var elenco = el('div', 'offlist'); elenco.setAttribute('role', 'list'); elenco.setAttribute('aria-label', 'Prodotti da condividere'); box.appendChild(elenco);
      var esito = el('div', 'note', ''); box.appendChild(esito);
      var barra = el('div', 'offbar'), tutti = el('button', 'btn', 'Pronti'), arr = el('button', 'btn', 'Completa'), invia = el('button', 'btn primary', 'Invia'), rim = el('button', 'btn', 'Rimanda'), ignora = el('button', 'btn bad', 'Nascondi');
      tutti.setAttribute('aria-label', 'Spunta tutti i prodotti pronti'); ignora.setAttribute('aria-label', 'Non proporre più');
      [tutti, arr, invia, rim, ignora].forEach(function (b) { b.type = 'button'; barra.appendChild(b); });
      function scelti() { return Object.keys(sel).filter(function (k) { return sel[k]; }); }
      function conta() { var n = scelti().length; arr.textContent = 'Completa' + (n ? ' (' + n + ')' : ''); invia.textContent = 'Invia' + (n ? ' (' + n + ')' : ''); rim.textContent = 'Rimanda' + (n ? ' (' + n + ')' : ''); ignora.textContent = 'Nascondi' + (n ? ' (' + n + ')' : ''); rim.disabled = !n || s.sola_lettura; invia.disabled = !n || !s.configurato || s.sola_lettura; arr.disabled = !n || s.sola_lettura; ignora.disabled = !n || s.sola_lettura; }
      function visibile(p) { return (OFF_FLT === 'Tutti' || (OFF_FLT === 'Pronti' && pronto(p)) || (OFF_FLT === 'Da completare' && !pronto(p))) && (OFF_PRJ === 'Tutti' || OFF_PRJ === p.progetto); }
      function applica() { lista.forEach(function (p) { righe[p.barcode].card.hidden = !visibile(p); }); }
      lista.forEach(function (p) {
        var c = el('article', 'card offcard'), top = el('div', 'offrow'), cbl = el('label', 'hs-chk'), cb = el('input'); cb.type = 'checkbox'; cb.setAttribute('aria-label', 'Seleziona ' + p.nome); cbl.appendChild(cb);
        var th = el('div', 'th'); offFoto(th, p);
        var tx = el('div', 'offtx'), nm = el('button', 'offname', p.nome); nm.type = 'button'; nm.addEventListener('click', function () { apriOffScheda(p.barcode, loadOff); });
        tx.appendChild(nm); var sm = [p.marca, p.confezione].filter(Boolean).join(' · '); if (sm) tx.appendChild(el('div', 'm', sm));
        var bd = el('div', 'offbadges'); bd.appendChild(el('span', 'badge', p.progetto_nome));
        bd.appendChild(el('span', 'badge ' + (pronto(p) ? 'okb' : 'missb'), pronto(p) ? 'completo' : 'mancano informazioni'));
        tx.appendChild(bd);
        top.appendChild(cbl); top.appendChild(th); top.appendChild(tx); c.appendChild(top); c.setAttribute('role', 'listitem');
        var nt = el('div', 'note', ''); c.appendChild(nt); righe[p.barcode] = { card: c, nt: nt };
        cb.addEventListener('change', function () { sel[p.barcode] = cb.checked; conta(); });
        elenco.appendChild(c);
      });
      if (!lista.length) { elenco.removeAttribute('role'); elenco.appendChild(el('p', 'empty', 'Niente da condividere per ora.')); }
      else box.insertBefore(barra, elenco);   // barra fissa in alto, sempre a portata di dito
      tutti.addEventListener('click', function () {
        var pr = lista.filter(pronto); var tutto = pr.some(function (p) { return !sel[p.barcode]; });
        lista.forEach(function (p) { sel[p.barcode] = tutto && pronto(p); });
        Array.prototype.forEach.call(elenco.querySelectorAll('input[type=checkbox]'), function (x, i) { x.checked = !!sel[lista[i].barcode]; }); conta();
      });
      arr.addEventListener('click', function () {
        var cod = scelti(); if (!cod.length) return; arr.disabled = true; note(esito, 'Cerco i dati dal codice a barre… continua anche se esci da qui.');
        api('POST', 'api/off/arricchisci', { barcodes: cod }).then(function () { toast('Completamento avviato.'); sel = {}; offTimer = setTimeout(loadOff, 20000); conta(); }).catch(function (e) { note(esito, 'Non avviato: ' + e.message, 'warn'); conta(); });
      });
      invia.addEventListener('click', function () {
        var voci = scelti().map(function (k) { return { barcode: k }; });
        if (!voci.length) return; invia.disabled = ignora.disabled = arr.disabled = true; note(esito, 'Invio in corso… può volerci qualche secondo per prodotto.');
        api('POST', 'api/off/invia', { voci: voci }).then(function (r) {
          var ok = 0; (r.esiti || []).forEach(function (e) { if (e.ok) ok++; if (righe[e.barcode]) note(righe[e.barcode].nt, e.messaggio, e.ok ? 'ok' : 'warn'); });
          note(esito, ok + ' inviati su ' + voci.length + '. I rifiutati restano nell\'elenco.', ok === voci.length ? 'ok' : 'warn');
          azzeraCache(); setTimeout(function () { aggiornaConteggi(true); loadOff(); }, 3000);
        }).catch(function (e) { note(esito, 'Non inviato: ' + e.message, 'warn'); conta(); });
      });
      rim.addEventListener('click', function () {   // esce dall'elenco finché il prodotto non viene caricato di nuovo
        var cod = scelti(); if (!cod.length) return; rim.disabled = true;
        api('POST', 'api/off/rimanda', { barcodes: cod }).then(function () { toast('Rimandato: tornerà quando carichi di nuovo il prodotto.'); aggiornaConteggi(true); loadOff(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); conta(); });
      });
      var armato = 0;
      ignora.addEventListener('click', function () {   // due tocchi per confermare (i popup del browser nell'app non sempre si aprono)
        var cod = scelti(); if (!cod.length) return;
        if (!armato) { armato = setTimeout(function () { armato = 0; conta(); }, 5000); ignora.textContent = 'Sicuro? (' + cod.length + ')'; return; }
        clearTimeout(armato); armato = 0;
        api('POST', 'api/off/ignora', { barcodes: cod }).then(function () { toast('Fatto: non verranno più proposti.'); aggiornaConteggi(true); loadOff(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); });
      });
      var nasc = el('div', 'offnasc'), nb = el('button', 'btn ghost', OFF_NASC ? 'Nascondi i messi da parte' : 'Mostra i messi da parte' + ((s.ignorati + (s.rimandati || 0)) ? ' (' + (s.ignorati + (s.rimandati || 0)) + ')' : ''));
      nb.type = 'button'; nasc.appendChild(nb); var nl = el('div', ''); nasc.appendChild(nl); box.appendChild(nasc);
      function mostraNascosti() {
        nl.textContent = 'Carico…';
        api('GET', 'api/off/nascosti').then(function (l) {
          nl.textContent = '';
          if (!l.length) { nl.appendChild(el('p', 'm', 'Non hai messo da parte niente.')); return; }
          nl.appendChild(el('p', 'm', 'Messi da parte da te. «Ripristina» li rimette tra quelli da gestire.'));
          l.forEach(function (x) {
            var r = el('div', 'card offcard nascosto'), t = el('div', 'offtx'), bt = el('button', 'btn', 'Ripristina'); bt.type = 'button'; bt.disabled = !!st.ro;
            t.appendChild(el('b', '', x.nome)); t.appendChild(el('div', 'm', [x.progetto_nome, x.tipo === 'differenze' ? 'differenze con OFF' : x.stato === 'rimandato' ? 'rimandato' : 'non più proposto', (x.quando || '').slice(0, 10)].filter(Boolean).join(' · ')));
            r.appendChild(t); r.appendChild(bt); nl.appendChild(r);
            bt.addEventListener('click', function () { bt.disabled = true; api('POST', 'api/off/ripristina', { voci: [{ barcode: x.barcode, tipo: x.tipo }] }).then(function () { toast('Ripristinato.'); aggiornaConteggi(true); loadOff(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); bt.disabled = false; }); });
          });
        }).catch(function (e) { nl.textContent = 'Non riesco a leggere l\'elenco: ' + e.message; });
      }
      nb.addEventListener('click', function () { OFF_NASC = !OFF_NASC; loadOff(); });
      if (OFF_NASC) mostraNascosti();
      applica(); conta();
      if (s.in_corso && st.tab === 'off') offTimer = setTimeout(loadOff, 6000);
    }).catch(function (e) { box.textContent = 'Non riesco a leggere l\'elenco: ' + e.message; });
  }
  /* scheda di cosa invierò: tutti i campi, modificabili; «Completa» cerca dal codice a barre */
  function apriOffScheda(bc, dopo) {
    var old = $('offscheda'); if (old) old.remove();
    var ov = el('div', ''); ov.id = 'offscheda'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var bar = el('div', 'sc-bar'), x = el('button', 'sq', '←'); x.type = 'button'; x.setAttribute('aria-label', 'Chiudi'); bar.appendChild(x); bar.appendChild(el('b', '', 'Cosa invio a Open Food Facts'));
    var body = el('div', 'sc-body'), foot = el('div', 'sc-foot offfoot');
    ov.appendChild(bar); ov.appendChild(body); ov.appendChild(foot); document.body.appendChild(ov);
    var salvaAuto = null;
    function chiudi() { ov.remove(); if (dopo) dopo(); }
    x.addEventListener('click', function () { if (salvaAuto && !st.ro && !ov.dataset.fatto) { salvaAuto().then(chiudi, chiudi); } else chiudi(); });   // salva da solo le correzioni
    body.textContent = 'Carico…';
    function disegna(d) {
      body.textContent = ''; foot.textContent = '';
      var c = d.campi, inp = {};
      var testa = el('div', 'offhead'), th = el('div', 'th big'); offFoto(th, { barcode: d.barcode, foto: d.foto, immagine: '' }); testa.appendChild(th);
      var tt = el('div', ''); tt.appendChild(el('b', '', d.progetto_nome)); tt.appendChild(el('div', 'm', 'Codice ' + d.barcode));
      tt.appendChild(el('div', 'm', d.arricchito ? 'Completato da: ' + (d.fonte || 'ricerca per codice') : 'Non ancora completato dal codice a barre'));
      testa.appendChild(tt); body.appendChild(testa);
      if (d.manca.length) body.appendChild(el('p', 'note warn', 'Mancano alcune informazioni. Puoi completarle o inviarlo così.'));
      else body.appendChild(el('p', 'note ok', 'Scheda completa.'));
      var fotoRiga = el('div', 'offfoto');
      function bottoneFoto(lato, testo) {
        var l = el('label', 'btn', testo), i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; l.appendChild(i); fotoRiga.appendChild(l);
        i.addEventListener('change', function () {
          var f = i.files && i.files[0]; if (!f) return; note(nt, 'Carico la foto…');
          resizeImage(f).then(function (b) { var fd = new FormData(); fd.append('barcode', d.barcode); fd.append('lato', lato); fd.append('file', b, 'foto.jpg'); return api('POST', 'api/off/scheda', { barcode: d.barcode, campi: valori() }).then(function () { return api('POST', 'api/off/foto', undefined, undefined, fd); }); })
            .then(function () {
              if (lato !== 'retro') return api('GET', 'api/off/scheda/' + d.barcode).then(disegna);
              // il retro si legge in background: intanto puoi passare ad altri prodotti, i dati si salvano da soli
              return api('POST', 'api/off/arricchisci', { barcodes: [d.barcode], sfondo: true }).then(function () { toast('Leggo il retro in background: i dati si salvano da soli.'); chiudi(); });
            }).catch(function (e) { note(nt, 'Foto non salvata: ' + e.message, 'warn'); });
        });
      }
      bottoneFoto('fronte', d.foto ? 'Cambia foto fronte' : 'Foto fronte');
      bottoneFoto('retro', d.retro ? 'Cambia foto retro' : 'Foto retro (facoltativa)');
      body.appendChild(fotoRiga);
      if (d.retro) { var tr = el('div', 'th big'); var imr = document.createElement('img'); imr.alt = 'Retro'; imr.src = './api/off/foto/' + encodeURIComponent(d.barcode) + '/retro?t=' + Date.now(); tr.appendChild(imr); testa.appendChild(tr); }
      else if (d.manca.indexOf('ingredienti') >= 0 || d.manca.indexOf('valori nutrizionali') >= 0) body.appendChild(el('p', 'm', 'Per ingredienti e valori nutrizionali esatti scatta anche il retro della confezione: l\'AI legge l\'etichetta.'));
      if (d.immagine_web && !d.foto) body.appendChild(el('p', 'm', 'Online c\'è un\'immagine del prodotto, ma non la invio: le foto di altri siti hanno diritti d\'autore. Scatta tu la foto della confezione (fronte).'));
      var nt = el('div', 'note', ''); body.appendChild(nt);
      function campo(k, label, multi) {
        var w = el('label', 'fld'); w.appendChild(el('span', '', label + ((d.modificati || []).indexOf(k) >= 0 ? ' · modificato da te' : '')));
        var i = multi ? el('textarea') : el('input'); if (!multi) i.type = 'text'; else i.rows = 3; i.value = c[k] || ''; i.setAttribute('aria-label', label); w.appendChild(i); body.appendChild(w); inp[k] = i; return i;
      }
      campo('nome', 'Nome esatto del prodotto'); campo('marca', 'Marca'); campo('confezione', 'Confezione (es. 500 g, 1,5 L)'); campo('descrizione', 'Descrizione generica');
      campo('categorie', 'Categorie (separate da virgola)'); campo('etichette', 'Etichette (bio, senza glutine…)');
      if (d.progetto !== 'products') campo('ingredienti', 'Ingredienti', true);
      if (d.progetto === 'food' || d.progetto === 'pet') campo('allergeni', 'Allergeni');
      campo('origine', 'Origine'); campo('imballaggio', 'Materiali della confezione');
      if (d.progetto === 'food') {
        body.appendChild(el('h3', 'sez', 'Valori nutrizionali per 100 g / 100 ml'));
        var g = el('div', 'nutgrid'); body.appendChild(g);
        OFF_NUTRI.forEach(function (n) { var w = el('label', 'fld'); w.appendChild(el('span', '', n[1])); var i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = c['n_' + n[0]] || ''; i.setAttribute('aria-label', n[1]); w.appendChild(i); g.appendChild(w); inp['n_' + n[0]] = i; });
      }
      function valori() { var o = {}; Object.keys(inp).forEach(function (k) { o[k] = inp[k].value.trim(); }); return o; }
      salvaAuto = function () { return api('POST', 'api/off/scheda', { barcode: d.barcode, campi: valori() }); };
      var comp = el('button', 'btn', 'Completa dal codice a barre'), salva = el('button', 'btn primary', 'Fatto');
      [comp, salva].forEach(function (b) { b.type = 'button'; foot.appendChild(b); });
      comp.addEventListener('click', function () {
        comp.disabled = salva.disabled = true;
        api('POST', 'api/off/scheda', { barcode: d.barcode, campi: valori() }).then(function () { return api('POST', 'api/off/arricchisci', { barcodes: [d.barcode], sfondo: true }); })
          .then(function () { toast('Completo in background: i dati si salvano da soli.'); chiudi(); })
          .catch(function (e) { note(nt, 'Non riuscito: ' + e.message, 'warn'); comp.disabled = salva.disabled = false; });
      });
      salva.addEventListener('click', function () {
        salva.disabled = true; ov.dataset.fatto = '1';
        api('POST', 'api/off/scheda', { barcode: d.barcode, campi: valori() }).then(function () { toast('Salvato.'); chiudi(); }).catch(function (e) { note(nt, 'Non salvato: ' + e.message, 'warn'); salva.disabled = false; });
      });
      if (s_ro()) { salva.disabled = comp.disabled = true; note(nt, 'Sola lettura attiva: le modifiche sono disattivate.', 'warn'); }
    }
    function s_ro() { return !!st.ro; }
    api('GET', 'api/off/scheda/' + bc).then(disegna).catch(function (e) { body.textContent = 'Non riesco a leggere la scheda: ' + e.message; });
  }

  /* ---------- da inserire (bozze) ---------- */
  function loadBozze() {
    ensureRef().then(function () { return api('GET', 'api/bozze'); }).then(function (l) { renderBozze(l || []); })
      .catch(function (e) { toast('Bozze non caricate: ' + e.message, true); });
  }
  function aggiornaDaFare() {
    var nb = st.nb || 0, na = st.na || 0, ns = st.ns || 0, nc = st.nc || 0, v = $('da-fare-vuoto');
    if (v) v.hidden = !!(nb || na || ns || nc);
    if (st.tab === 'bozze') $('sub').textContent = (nb || na || ns || nc) ? [ns ? ns + (ns === 1 ? ' in scadenza' : ' in scadenza') : '', nb ? nb + ' da inserire' : '', na ? na + (na === 1 ? ' proposta AI' : ' proposte AI') : '', nc ? nc + (nc === 1 ? ' differenza con Open Food Facts' : ' differenze con Open Food Facts') : ''].filter(Boolean).join(' · ') : 'Niente da fare';
  }
  /* ---------- Open Food Facts: differenze (approvazione prima di scrivere, sul foglio o su Open Food Facts) ---------- */
  var ETICHETTA_AZ = { foglio: 'Usa OFF', nessuna: 'Lascia', off: 'Invia il mio' }, ORDINE_AZ = { foglio: 0, nessuna: 1, off: 2 };
  function loadOffConf() {
    api('GET', 'api/off/confronti').then(function (l) { renderOffConf(l || []); }).catch(function () { renderOffConf([]); });
  }
  function renderOffConf(list) {
    var box = $('off-conf'); if (!box) return; box.textContent = '';
    st.nc = list.length; aggiornaDaFare();
    if (!list.length) return;
    var h = el('h3', 'sez', 'Open Food Facts · differenze (' + list.length + ')'); box.appendChild(h);
    box.appendChild(el('p', 'm oc-intro', 'Controlla le schede e scegli per ogni voce: «Usa OFF» allinea il tuo foglio, «Lascia» non cambia niente, «Invia il mio» manda il tuo dato dove OFF è vuoto. In fondo premi una sola volta «Applica le scelte»: lavoro in background.'));
    var schede = [], lstC = el('div', 'hs-lista'); lstC.setAttribute('role', 'list'); box.appendChild(lstC);
    function dopoApplica() { azzeraCache(); setTimeout(function () { aggiornaConteggi(true); loadOffConf(); }, 8000); setTimeout(function () { aggiornaConteggi(true); loadOffConf(); }, 30000); }
    list.forEach(function (sc) {
      var c = el('article', 'card oc'), scelte = {}, ctrl = {};
      schede.push({ sc: sc, scelte: scelte, el: c, usaOff: function () { (sc.voci || []).forEach(function (v) { if ((v.azioni || []).indexOf('foglio') >= 0) { scelte[v.campo] = 'foglio'; ctrl[v.campo].forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.az === 'foglio')); }); } }); } });
      var nm = el('button', 'oc-nome', sc.nome); nm.type = 'button'; nm.addEventListener('click', function () { openScheda(sc.barcode); }); c.appendChild(nm);
      if (sc.progetto_nome) c.appendChild(el('div', 'm', sc.progetto_nome + ' · codice ' + sc.barcode));
      (sc.voci || []).forEach(function (v) {
        var riga = el('div', 'oc-voce'); riga.appendChild(el('div', 'oc-et', v.etichetta));
        var due = el('div', 'oc-due');
        [['Il tuo foglio', v.nostro], ['Open Food Facts', v.off]].forEach(function (x) {
          var col = el('div', 'oc-col'); col.appendChild(el('small', '', x[0]));
          var t = el('div', 'oc-val' + (x[1] ? '' : ' vuoto'), x[1] || '— vuoto —');
          if (x[1]) { t.tabIndex = 0; t.setAttribute('role', 'button'); t.setAttribute('aria-expanded', 'false'); t.setAttribute('aria-label', x[0] + ': ' + x[1]); var tgl = function () { var a = t.classList.toggle('aperto'); t.setAttribute('aria-expanded', String(a)); }; t.addEventListener('click', tgl); t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tgl(); } }); }
          col.appendChild(t); due.appendChild(col);
        });
        riga.appendChild(due);
        var az = (v.azioni && v.azioni.length ? v.azioni.slice() : ['nessuna']).sort(function (a, b) { return (ORDINE_AZ[a] || 0) - (ORDINE_AZ[b] || 0); }), seg = el('div', 'seg oc-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', v.etichetta);
        scelte[v.campo] = az.indexOf('foglio') >= 0 ? 'foglio' : az.indexOf(v.suggerita) >= 0 ? v.suggerita : az[az.length - 1];
        ctrl[v.campo] = [];
        az.forEach(function (a) {
          var b = el('button', '', ETICHETTA_AZ[a] || a); b.type = 'button'; b.dataset.az = a; b.setAttribute('aria-pressed', String(scelte[v.campo] === a));
          b.addEventListener('click', function () { scelte[v.campo] = a; ctrl[v.campo].forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
          ctrl[v.campo].push(b); seg.appendChild(b);
        });
        seg.style.gridTemplateColumns = 'repeat(' + az.length + ',minmax(0,1fr))';
        riga.appendChild(seg); c.appendChild(riga);
      });
      var nt = el('div', 'note', ''); c.appendChild(nt); if (sc.errore) note(nt, 'Non riuscito l\'ultima volta: ' + sc.errore, 'warn');
      var bt = el('div', 'btns'), no = el('button', 'btn bad', 'Non proporre più');
      no.type = 'button'; bt.appendChild(no); c.appendChild(bt);
      if (st.ro) { no.disabled = true; }
      var armato = 0;
      no.addEventListener('click', function () {   // due tocchi per confermare
        if (!armato) { armato = setTimeout(function () { armato = 0; no.textContent = 'Non proporre più'; }, 5000); no.textContent = 'Tocca ancora'; return; }
        clearTimeout(armato); armato = 0; no.disabled = true;
        api('POST', 'api/off/confronti/ignora', { barcode: sc.barcode }).then(function () { toast('Fatto: non verrà più proposto.'); aggiornaConteggi(true); loadOffConf(); }).catch(function (e) { toast('Non riuscito: ' + e.message, true); no.disabled = !!st.ro; });
      });
      c.setAttribute('role', 'listitem'); lstC.appendChild(c);
    });
    // un'unica applicazione per tutte le schede, con le scelte fatte su ciascuna
    var barra = el('div', 'offbar oc-bar'), tutte = el('button', 'btn primary', 'Applica le scelte (' + list.length + ')');
    tutte.type = 'button'; barra.appendChild(tutte); box.appendChild(barra);
    if (st.ro) tutte.disabled = true;
    tutte.addEventListener('click', function () {
      tutte.disabled = true;
      api('POST', 'api/off/confronti/applica_tutte', { voci: schede.map(function (x) { return { barcode: x.sc.barcode, scelte: x.scelte }; }) }).then(function () {
        toast('Applico tutte le scelte in background.'); box.textContent = ''; st.nc = 0; aggiornaDaFare(); dopoApplica();
      }).catch(function (e) { toast('Non avviato: ' + e.message, true); tutte.disabled = !!st.ro; });
    });
  }
  function loadScad() {
    api('GET', 'api/scadenze').then(function (l) { renderScad(l || []); }).catch(function () { renderScad([]); });
  }
  function renderScad(list) {   // prodotti scaduti o in scadenza: toccando si apre la scheda
    var box = $('scad-list'); box.textContent = ''; st.ns = list.length; aggiornaDaFare();
    if (!list.length) return;
    box.appendChild(el('h3', 'sez', 'Scadenze (' + list.length + ')'));
    var lst = el('div', 'hs-lista'); lst.setAttribute('role', 'list'); box.appendChild(lst);
    list.forEach(function (s) {
      var c = el('article', 'card scad ' + (s.giorni < 0 ? 'scaduto' : s.giorni <= 2 ? 'urgente' : '')); c.tabIndex = 0; c.setAttribute('role', 'button');
      var quando = s.giorni < 0 ? 'scaduto da ' + (-s.giorni) + (s.giorni === -1 ? ' giorno' : ' giorni') : s.giorni === 0 ? 'scade oggi' : s.giorni === 1 ? 'scade domani' : 'scade tra ' + s.giorni + ' giorni';
      var h2 = el('h2', ''), em = el('span', '', (s.giorni < 0 ? '⛔ ' : s.giorni <= 2 ? '⚠️ ' : '⏳ ')); em.setAttribute('aria-hidden', 'true'); h2.appendChild(em); h2.appendChild(document.createTextNode(s.nome)); c.appendChild(h2);
      c.appendChild(el('div', 'why', quando + ' (' + s.scadenza + ') · ' + s.qta + ' pz · ' + s.luogo));
      c.setAttribute('aria-label', s.nome + ', ' + quando + ', ' + s.qta + ' pz, ' + s.luogo + '. Apre la scheda');
      c.addEventListener('click', function () { openScheda(s.barcode); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openScheda(s.barcode); } });
      var li = el('div', 'hs-li'); li.setAttribute('role', 'listitem'); li.appendChild(c); lst.appendChild(li);
    });
  }
  function renderBozze(list) {
    var box = $('bozze-list'); box.textContent = '';
    st.nb = list.length; aggiornaDaFare();
    clearTimeout(st.tAttesa);
    if (list.some(function (b) { return b.stato === 'IN_ELABORAZIONE'; })) {   // l'AI sta ancora leggendo una foto: ricarico da solo finché non finisce
      st.tAttesa = setTimeout(function () { if (st.tab === 'bozze' && !document.activeElement.matches('input,select,textarea')) loadBozze(); else renderBozze(list); }, 6000);
    }
    if (list.length) box.appendChild(el('h3', 'sez', 'Da inserire (' + list.length + ')'));
    if (!list.length) return;
    var lstB = el('div', 'hs-lista'); lstB.setAttribute('role', 'list'); box.appendChild(lstB);
    list.forEach(function (b) {
      var c = el('article', 'card'), h2b = el('h2', '', b.nome || ('Codice ' + b.barcode)); h2b.id = 'bz-' + b.id; c.setAttribute('aria-labelledby', h2b.id);
      c.appendChild(h2b);
      c.appendChild(el('div', 'm', 'Codice ' + b.barcode + ' · ' + b.movimento + ' ' + b.quantita + ' a ' + b.location + (b.fonte ? ' · ' + b.fonte : '')));
      if (b.nota) c.appendChild(el('div', 'why', b.nota));
      if (b.foto) { var a = el('a', 'm', 'Apri la foto'); a.href = b.foto; a.target = '_blank'; a.rel = 'noopener'; c.appendChild(a); }
      var nome = campoTesto(c, 'Nome', b.nome), marca = campoTesto(c, 'Marca', b.marca), conf = campoTesto(c, 'Confezione', b.confezione);
      var f = campiCatSot(c, b.categoria, b.sottocategoria, b.tipo);
      var nt = el('div', 'note', ''); c.appendChild(nt);
      function campi() { return { nome: nome.value.trim(), marca: marca.value.trim(), confezione: conf.value.trim(), categoria: f.cat.value, sottocategoria: f.sot.value, tipo: f.tipo.value.trim() }; }
      var bt = el('div', 'btns'), cerca = el('button', 'btn', 'Cerca e suggerisci'), salva = el('button', 'btn', 'Salva bozza'),
        ok = el('button', 'btn ok', "Aggiungi all'inventario"), no = el('button', 'btn bad', 'Scarta');
      [ok, cerca, salva, no].forEach(function (x) { x.type = 'button'; bt.appendChild(x); });   // l'azione principale per prima, anche per VoiceOver
      ok.disabled = salva.disabled = no.disabled = st.ro;
      var base = 'api/bozze/' + encodeURIComponent(b.id) + '/';
      function blocca(v) { [cerca, salva, ok, no].forEach(function (x) { x.disabled = v || (st.ro && x !== cerca); }); }
      cerca.addEventListener('click', function () {   // completa solo i campi vuoti; se non trova nulla non cambia niente
        blocca(true); note(nt, 'Cerco nei database e chiedo all\'AI…');
        api('GET', 'api/cerca/' + encodeURIComponent(b.barcode)).catch(function () { return { found: false }; }).then(function (r) {
          if (r && r.found) { if (!nome.value.trim() && r.nome) nome.value = r.nome; if (!marca.value.trim() && r.marca) marca.value = r.marca; if (!conf.value.trim() && r.confezione) conf.value = r.confezione; }
          return api('POST', 'api/suggerisci', { nome: nome.value.trim(), marca: marca.value.trim(), confezione: conf.value.trim() }).then(function (a) {
            if (a && a.ai) {
              if (!f.cat.value && a.categoria) { f.cat.value = a.categoria; f.fill(); if (!f.sot.value && a.sottocategoria) f.sot.value = a.sottocategoria; }
              if (!f.tipo.value.trim() && a.tipo) f.tipo.value = a.tipo;
              note(nt, (r && r.found ? 'Trovato su ' + r.fonte + '. ' : 'Non trovato nei database. ') + 'Suggerimento AI inserito: controlla.', 'ok');
            } else note(nt, (r && r.found ? 'Trovato su ' + r.fonte + '. ' : 'Non trovato nei database. ') + 'L\'AI non ha risposto: completa a mano.', 'warn');
          });
        }).catch(function (e) { note(nt, 'Ricerca non riuscita: ' + e.message, 'warn'); }).then(function () { blocca(false); });
      });
      salva.addEventListener('click', function () {
        blocca(true);
        api('POST', base + 'salva', { campi: campi() }).then(function () { toast('Bozza salvata.'); }).catch(function (e) { toast('Non salvata: ' + e.message, true); }).then(function () { blocca(false); });
      });
      ok.addEventListener('click', function () {
        var k = campi();
        if (!k.nome) { toast('Il nome è obbligatorio.', true); nome.focus(); return; }
        if (!k.categoria || !k.sottocategoria) { toast('Scegli categoria e sottocategoria.', true); return; }
        blocca(true);
        api('POST', base + 'conferma', { campi: k }).then(function () { toast('Prodotto inserito.'); azzeraCache(); loadBozze(); })
          .catch(function (e) { blocca(false); toast('Non inserito: ' + e.message, true); });
      });
      no.addEventListener('click', function () {
        blocca(true);
        api('POST', base + 'scarta', {}).then(function () { toast('Bozza scartata.'); loadBozze(); }).catch(function (e) { blocca(false); toast('Non riuscito: ' + e.message, true); });
      });
      c.appendChild(bt);
      function aggiungiSwipe() {   // completa = nome, categoria e sottocategoria; altrimenti avvisa e porta al primo campo mancante
        var mancante = !nome.value.trim() ? nome : !f.cat.value ? f.cat : !f.sot.value ? f.sot : null;
        if (mancante) { if (navigator.vibrate) { try { navigator.vibrate(60); } catch (e) { /* ok */ } } toast('Completa prima i campi.', true); try { mancante.scrollIntoView({ block: 'center' }); mancante.focus(); } catch (e) { /* ok */ } return; }
        if (!ok.disabled) ok.click();
      }
      var liB = swipeRiga(c, { right: { label: '＋ Aggiungi all\'inventario', ok: function () { return !st.ro; }, fn: aggiungiSwipe },
                               left: { label: 'Scarta', ok: function () { return !no.disabled; }, conferma: 'Scarto «' + (b.nome || b.barcode) + '»…', fn: function () { if (!no.disabled) no.click(); } } });
      liB.setAttribute('role', 'listitem'); lstB.appendChild(liB);   // i gesti hanno anche i pulsanti veri «Aggiungi all'inventario» e «Scarta»
    });
  }

  /* ---------- approvazioni ---------- */
  function loadAppr() {
    ensureRef().then(function () { return api('GET', 'api/approvazioni'); }).then(function (list) { renderAppr(list || []); })
      .catch(function (e) { toast('Approvazioni non caricate: ' + e.message, true); });
  }
  function renderAppr(list) {
    var box = $('appr'); box.textContent = '';
    st.na = list.length; aggiornaDaFare();
    if (list.length) box.appendChild(el('h3', 'sez', 'Proposte AI da approvare (' + list.length + ')'));
    if (!list.length) return;
    var lstA = el('div', 'hs-lista'); lstA.setAttribute('role', 'list'); box.appendChild(lstA);
    var h3a = box.querySelector('h3.sez'); if (h3a) h3a.setAttribute('aria-live', 'polite');   // il contatore si aggiorna quando si approva
    list.forEach(function (a) {
      var c = el('article', 'card'), pd = function (cls, k, v) { var r = el('div', 'pd ' + cls); r.appendChild(el('div', 'k', k)); r.appendChild(el('div', 'v', v)); return r; };
      var h2a = el('h2', '', a.titolo + (a.sicurezza != null ? ' · sicura al ' + a.sicurezza + '%' : '')); h2a.id = 'ap-' + a.id; c.setAttribute('aria-labelledby', h2a.id); c.appendChild(h2a);
      if (a.prima) c.appendChild(pd('prima', 'ATTUALE', a.prima));
      c.appendChild(pd('dopo', 'NUOVO', a.dopo));
      if (a.motivo) c.appendChild(el('div', 'why', a.motivo));
      if (a.prodotti && a.prodotti.length) { var pb = el('div', 'prodgen'); pb.appendChild(el('div', 'k', 'PRODOTTI COINVOLTI')); a.prodotti.forEach(function (t) { pb.appendChild(el('div', 'pg', t)); }); c.appendChild(pb); }
      var K = a.campi || {}, ed = null, nome, f, scorta;
      var form = el('div', 'edit'); form.hidden = true;
      if (a.genere === 'P') { nome = campoTesto(form, 'Nome', K.nome); f = campiCatSot(form, K.categoria, K.sottocategoria, K.tipo); }
      else if (a.genere === 'T') { nome = campoTesto(form, 'Nome del tipo', K.tipo); scorta = campoTesto(form, 'Scorta minima', K.scorta_min == null ? 0 : K.scorta_min); scorta.type = 'number'; scorta.min = '0'; var wl = scorta.parentNode, dv = el('div', 'fld'); dv.appendChild(wl.firstChild); dv.appendChild(stepper(scorta)); wl.parentNode.replaceChild(dv, wl); }
      c.appendChild(form);
      var bt = el('div', 'btns'), ok = el('button', 'btn ok', 'Approva'), cor = el('button', 'btn', 'Correggi'), no = el('button', 'btn bad', 'Rifiuta');
      [ok, cor, no].forEach(function (x) { x.type = 'button'; bt.appendChild(x); });
      if (a.genere === 'C' || a.genere === 'R') cor.hidden = true;
      if (a.genere === 'R') { if (a.info) { ok.hidden = true; no.textContent = 'Ok, visto'; } else { ok.textContent = a.etichetta || 'Applica'; no.textContent = 'Ignora'; } }
      function leggi() {
        if (a.genere === 'P') return { nome: nome.value.trim(), categoria: f.cat.value, sottocategoria: f.sot.value, tipo: f.tipo.value.trim() };
        if (a.genere === 'T') return { scorta_min: Number(scorta.value || 0), tipo: nome.value.trim() };
        return {};
      }
      function invia(azione, campi, msg) {
        [ok, cor, no].forEach(function (x) { x.disabled = true; });
        var riga = c.parentNode ? c : null;
        if (riga) { riga.style.transition = 'opacity .15s'; riga.style.opacity = '.35'; riga.style.pointerEvents = 'none'; }   // risposta immediata: la carta si attenua mentre il foglio si aggiorna
        api('POST', 'api/approvazioni/' + encodeURIComponent(a.id), { azione: azione, campi: campi }).then(function () {
          toast(msg); azzeraCache();
          var wrap = (riga && riga.closest('.sw')) || riga;   // niente nuova lettura dell'elenco: si toglie la carta e si aggiorna il contatore
          if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
          st.na = Math.max(0, (st.na || 1) - 1); aggiornaDaFare();
          var h3 = box.querySelector('h3.sez'); if (h3) { if (st.na) h3.textContent = 'Proposte AI da approvare (' + st.na + ')'; else h3.remove(); }
        }).catch(function (e) { [ok, cor, no].forEach(function (x) { x.disabled = false; }); if (riga) { riga.style.opacity = ''; riga.style.pointerEvents = ''; } toast('Non riuscito: ' + e.message, true); });
      }
      function valido() {
        if (a.genere === 'T' && !nome.value.trim()) { toast('Il nome del tipo non può essere vuoto.', true); form.hidden = false; return false; }
        if (a.genere === 'T' && !(Number(scorta.value) >= 0)) { toast('La scorta minima non può essere negativa.', true); form.hidden = false; return false; }
        if (a.genere === 'P' && (!f.cat.value || !f.sot.value)) { toast('Scegli categoria e sottocategoria (tocca Correggi).', true); form.hidden = false; return false; }
        return true;
      }
      ok.addEventListener('click', function () { if (valido()) invia('APPROVA', leggi(), a.genere === 'R' ? 'Fatto.' : 'Approvata.'); });
      cor.addEventListener('click', function () { form.hidden = !form.hidden; cor.textContent = form.hidden ? 'Correggi' : 'Chiudi correzione'; });
      no.addEventListener('click', function () { invia('RIFIUTA', {}, 'Rifiutata.'); });
      c.appendChild(bt);
      if (a.genere === 'R' && a.info) ok.disabled = false;
      var liA = swipeRiga(c, {
        right: { label: '✓ Approva', ok: function () { return !ok.disabled; }, prima: valido, conferma: 'Approvo «' + a.titolo + '»…', fn: function () { if (a.genere === 'R' && a.info) { invia('RIFIUTA', {}, 'Fatto.'); return; } if (!ok.disabled) invia('APPROVA', leggi(), a.genere === 'R' ? 'Fatto.' : 'Approvata.'); } },
        left: { label: 'Rifiuta', ok: function () { return !no.disabled; }, conferma: 'Rifiuto «' + a.titolo + '»…', fn: function () { if (!no.disabled) no.click(); } } });
      liA.setAttribute('role', 'listitem'); lstA.appendChild(liA);   // anche qui i gesti hanno i pulsanti veri Approva / Rifiuta
    });
  }

  /* Accessibilità delle note di Da fare / Condividi / Spesa: «status» (cortesia) e «alert» quando è un errore o un avviso. */
  (function hsNote() {
    if (!window.MutationObserver) return;
    function ruolo(n) { var r = n.classList.contains('warn') ? 'alert' : 'status'; if (n.getAttribute('role') !== r) n.setAttribute('role', r); }
    var mo = new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'attributes') { if (m.target.classList.contains('note')) ruolo(m.target); return; }
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          function vuota(x) { if (!x.textContent) ruolo(x); }   // solo le note nate vuote, riempite poi: le note fisse non vengono rilette ogni volta
          if (n.classList.contains('note')) vuota(n);
          Array.prototype.forEach.call(n.querySelectorAll('.note'), vuota);
        });
      });
    });
    ['v-spesa', 'v-bozze', 'v-off'].forEach(function (id) { var v = document.getElementById(id); if (v) mo.observe(v, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); });
  })();

  /* ---------- scorrimento sulla barra in basso: cambia pagina ---------- */
  function navInd(extra, anim) {   // indicatore sotto la scheda attiva (come la tab bar di iOS): segue il dito durante lo swipe
    var nav = $('nav'), ind = $('nav-ind'), b = nav && nav.querySelector('button[aria-current=page]');
    if (!ind || !b) return;
    ind.style.width = b.offsetWidth + 'px'; ind.style.transition = anim === false ? 'none' : '';
    ind.style.transform = 'translate3d(' + (b.offsetLeft + (extra || 0)) + 'px,0,0)';
  }
  function swipeNav() {
    var nav = $('nav'), att = false, deciso = false, orizz = false, x0 = 0, y0 = 0, mx = 0, blocca = 0, traccia = [];
    var ids = [];
    function vicino(dir) { ids = idVisibili(); var n = ids.indexOf(st.tab) + dir; return n >= 0 && n < ids.length ? n : -1; }
    function inizio(cx, cy) { att = true; deciso = false; orizz = false; mx = 0; x0 = cx; y0 = cy; traccia = [[Date.now(), cx]]; }
    function muovi(cx, cy, ev) {
      var dx = cx - x0, dy = cy - y0;
      if (!deciso) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        deciso = true; orizz = Math.abs(dx) > Math.abs(dy) * 1.2;
        if (!orizz) { att = false; return; }
      }
      if (!orizz) return;
      if (ev && ev.cancelable) ev.preventDefault();
      mx = dx; traccia.push([Date.now(), cx]); if (traccia.length > 6) traccia.shift();
      ultimoX = cx; scorri(cx, false);
    }
    var ultimoX = 0, tmScorri = 0;
    function sotto(cx) {   // scheda visibile sotto il dito (le estremita contano come prima/ultima)
      var bs = [].slice.call(nav.querySelectorAll('button:not([hidden])')); if (!bs.length) return null;
      var r0 = bs[0].getBoundingClientRect(), rN = bs[bs.length - 1].getBoundingClientRect();
      if (cx <= r0.left) return bs[0]; if (cx >= rN.right) return bs[bs.length - 1];
      for (var i = 0; i < bs.length; i++) { var r = bs[i].getBoundingClientRect(); if (cx >= r.left && cx <= r.right) return bs[i]; }
      return null;
    }
    function scorri(cx, subito) {   // come la barra di iOS: l'indicatore segue il dito e la pagina sotto il dito si apre
      var b = sotto(cx), ind = $('nav-ind'); if (!b) return;
      if (ind) { ind.style.width = b.offsetWidth + 'px'; ind.style.transition = 'none'; ind.style.transform = 'translate3d(' + b.offsetLeft + 'px,0,0)'; }
      var id = b.dataset.tab; clearTimeout(tmScorri);
      if (id && id !== st.tab) { if (subito) show(id); else tmScorri = setTimeout(function () { if (id !== st.tab) { show(id); vibra('tic'); } }, 90); }
    }
    function fine(annullato) {
      if (!att) return; att = false;
      if (!orizz) return;
      orizz = false; blocca = Date.now(); clearTimeout(tmScorri);
      if (annullato) { navInd(0, true); return; }
      scorri(ultimoX, true); navInd(0, true);
    }
    nav.addEventListener('touchstart', function (e) { ultimoTouch = Date.now(); if (e.touches.length === 1) inizio(e.touches[0].clientX, e.touches[0].clientY); else att = false; }, { passive: true });
    nav.addEventListener('touchmove', function (e) { ultimoTouch = Date.now(); if (att && e.touches[0]) muovi(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    nav.addEventListener('touchend', function (e) { ultimoTouch = Date.now(); if (att && orizz && e.cancelable) e.preventDefault(); fine(false); }, { passive: false });
    nav.addEventListener('touchcancel', function () { ultimoTouch = Date.now(); fine(true); }, { passive: true });
    function mm(e) { muovi(e.clientX, e.clientY, e); }
    function mu() { document.removeEventListener('mousemove', mm, true); document.removeEventListener('mouseup', mu, true); fine(false); }
    nav.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || Date.now() - ultimoTouch < 800) return;
      inizio(e.clientX, e.clientY); document.addEventListener('mousemove', mm, true); document.addEventListener('mouseup', mu, true);
    });
    nav.addEventListener('click', function (e) { if (e.isTrusted && Date.now() - blocca < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener('resize', function () { navInd(0, false); });
    navInd(0, false);
  }
  function hintSwipe(vid) {   // suggerimento discreto, chiudibile e ricordato
    try { if (localStorage.getItem('swHint')) return; } catch (e) { /* ok */ }
    var v = $(vid); if (!v || v.querySelector('.sw-hint')) return;
    var h = el('div', 'sw-hint'), b = el('button', '', '✕'); b.type = 'button'; b.setAttribute('aria-label', 'Chiudi il suggerimento');
    h.appendChild(el('span', '', 'Suggerimento: scorri una riga verso sinistra per −1 (Scarico) o verso destra per +1 (Carico).')); h.appendChild(b);
    b.addEventListener('click', function () { try { localStorage.setItem('swHint', '1'); } catch (e) { /* ok */ } h.remove(); });
    v.insertBefore(h, v.firstChild);
  }
  function diagnosiGesti() {   // tocco lungo 3 s sul titolo: mostra se gli eventi di tocco e mouse arrivano
    var t = $('title'), tm = null;
    function via() { clearTimeout(tm); }
    function parti() {
      via(); tm = setTimeout(function () {
        var box = el('div', 'diag');
        box.appendChild(el('b', '', 'Diagnostica gesti'));
        box.appendChild(el('div', '', 'touchstart ' + swCont.touchstart + ' · touchmove ' + swCont.touchmove + ' · mousedown ' + swCont.mousedown + ' · pointerdown ' + swCont.pointerdown + ' · wheel ' + swCont.wheel));
        box.appendChild(el('div', '', 'ontouchstart: ' + ('ontouchstart' in window) + ' · maxTouchPoints: ' + (navigator.maxTouchPoints || 0) + ' · righe swipe: ' + document.querySelectorAll('.sw-fg').length));
        box.appendChild(el('div', '', String(navigator.userAgent).slice(0, 110)));
        var ok = el('button', 'btn', 'Chiudi'); ok.type = 'button'; ok.addEventListener('click', function () { box.remove(); }); box.appendChild(ok);
        document.body.appendChild(box);
      }, 3000);
    }
    t.addEventListener('touchstart', parti, { passive: true }); t.addEventListener('touchend', via, { passive: true }); t.addEventListener('touchcancel', via, { passive: true });
    t.addEventListener('mousedown', function () { if (Date.now() - ultimoTouch > 800) parti(); }); t.addEventListener('mouseup', via); t.addEventListener('mouseleave', via);
  }

  /* ---------- uso senza rete: banner, azioni in attesa, vibrazione ---------- */
  var MSG_CODA = 'Senza rete: azione in coda, parte da sola al ritorno della connessione.';
  function vibra(tipo) { try { if (window.haptic) window.haptic(tipo || 'tic'); else if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* mai bloccante */ } }
  function arr2(n) { return Math.round(n * 100) / 100; }
  function conCoda(righe) {   // le azioni ancora in coda non sono sul server: si sommano alle giacenze lette, cosi i numeri restano coerenti
    if (!CODA || !CODA.conta()) return righe;
    return (righe || []).map(function (r) { var d = CODA.delta(ctrlK(r)); return d ? Object.assign({}, r, { qta: arr2((r.qta || 0) + d) }) : r; });
  }
  function ritiraDalVisto(it) {   // azione scartata dalla coda: i numeri mostrati tornano come sul server
    var d = CODA.deltaDi(it), k = CODA.chiaveRiga(it.body || {});
    (st.stock || []).forEach(function (r) { if (ctrlK(r) === k) { r.qta = arr2((r.qta || 0) - d); if (st.tab === 'ctrl') ctrlAgg(r); } });
    if (st.tab === 'stock') renderStock();
  }
  function quando(ts) { var d = new Date(ts); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function nAzioni(n) { return n + (n === 1 ? ' azione' : ' azioni'); }
  var reteT = 0;
  function reteAggiorna() {
    var b = $('rete'); if (!b || !CODA) return;
    var n = CODA.conta(), off = CODA.senzaRete();
    b.hidden = !(off || n > 0); document.body.classList.toggle('con-rete', !b.hidden);
    $('rete-t').textContent = off ? 'Senza rete' + (n ? ' · ' + nAzioni(n) + ' in coda' : '') : nAzioni(n) + ' in attesa di invio';
    $('rete-vedi').hidden = !n; $('rete-vedi').textContent = 'Vedi (' + n + ')';
    $('rete-vedi').setAttribute('aria-label', 'Apri le azioni in attesa: ' + nAzioni(n));
    ctrlStato(); codaDisegna();
  }
  function reteProva(ms) {   // prova a rimandare la coda (o, se manca solo il segnale, a capire se la rete e tornata)
    if (!CODA) return; clearTimeout(reteT);
    reteT = setTimeout(function () {
      if (!CODA.conta()) {
        if (CODA.senzaRete() && navigator.onLine !== false) chiama('GET', 'api/config').then(function () { CODA.segnalaRete(true); }, function (e) { if (CODA.eRete(e)) CODA.segnalaRete(false); });
        return;
      }
      CODA.parti().then(function (es) {
        var n = es.inviate.length;
        if (n) { azzeraCache(); toast(nAzioni(n) + ' in coda inviat' + (n === 1 ? 'a' : 'e') + '.'); vibra('ok'); if (st.tab === 'stock') loadStock(); else if (st.tab === 'prod') loadProd(); }
        reteAggiorna();
      }, function () { reteAggiorna(); });
    }, ms || 0);
  }
  var codaApri = null;
  function codaDisegna() {
    var bg = $('coda-foglio'); if (!bg) return;
    var lista = bg.querySelector('.coda-lista'), n = CODA.conta(); lista.textContent = '';
    if (!n) { lista.appendChild(el('p', 'note', 'Nessuna azione in attesa.')); bg.querySelector('.coda-riprova').hidden = true; return; }
    bg.querySelector('.coda-riprova').hidden = false;
    CODA.elenco().forEach(function (it) {
      var r = el('div', 'coda-riga'), t = el('div', 'coda-t'); t.appendChild(el('b', '', it.label)); t.appendChild(el('span', '', 'Fatta alle ' + quando(it.ts)));
      var x = el('button', 'btn bad coda-x', 'Scarta'); x.type = 'button'; x.setAttribute('aria-label', 'Scarta: ' + it.label);
      x.addEventListener('click', function () { if (CODA.scarta(it.id)) { ritiraDalVisto(it); vibra('tic'); toast('Azione scartata.'); reteAggiorna(); } });
      r.appendChild(t); r.appendChild(x); lista.appendChild(r);
    });
  }
  function apriCoda() {
    if (!CODA) return; var vecchio = $('coda-foglio'); if (vecchio) vecchio.remove();
    var bg = el('div', ''); bg.id = 'coda-foglio'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'coda-tit');
    var box = el('div', 'pk'), h = el('h3', '', 'Azioni in attesa'); h.id = 'coda-tit'; box.appendChild(h);
    box.appendChild(el('p', 'note', 'Partono da sole, in ordine, quando torna la rete. Se non ti servono più, scartale.'));
    box.appendChild(el('div', 'coda-lista'));
    var ri = el('button', 'btn coda-riprova', 'Riprova ora'); ri.type = 'button'; ri.addEventListener('click', function () { reteProva(0); toast('Provo a inviare…'); }); box.appendChild(ri);
    var x = el('button', 'btn ghost', 'Chiudi'); x.type = 'button'; x.addEventListener('click', function () { bg.remove(); }); box.appendChild(x);
    bg.addEventListener('click', function (e) { if (e.target === bg) bg.remove(); });
    bg.appendChild(box); document.body.appendChild(bg); codaDisegna(); x.focus();
  }
  function reteInit() {
    var v = $('rete-vedi'); if (v) v.addEventListener('click', apriCoda);
    if (!CODA) return;
    window.addEventListener('online', function () { reteAggiorna(); reteProva(200); });
    window.addEventListener('offline', function () { reteAggiorna(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && (CODA.conta() || CODA.senzaRete())) reteProva(300); });
    setInterval(function () { if (CODA.conta() || CODA.senzaRete()) reteProva(0); }, 20000);
    reteAggiorna(); if (CODA.conta()) reteProva(1500);
  }

  function apriRicette() { if (window.apriRicette) window.apriRicette(api, toast); }
  if ($('ric-apri')) $('ric-apri').addEventListener('click', apriRicette);

  /* ---------- pulsante + (azioni rapide) ---------- */
  var FAB_SCHEDE = ['stock', 'prod', 'ctrl'];   // dove serve
  function fabVoci() {
    var v = [];
    v.push({ label: 'Carico / scarico', valore: function () { show('mov'); } });
    v.push({ label: 'Nuovo prodotto', valore: function () { show('mov'); resetForm(); note($('hint'), 'Prodotto nuovo: scansiona o scrivi il codice, poi aggiungi la foto del fronte.', 'warn'); } });
    v.push({ label: 'Foto della scadenza', valore: function () { show('mov'); st.tipo = 'Carico'; buildSeg('tipo', TIPI, 'tipo'); renderRiga(); $('scad-file').click(); } });
    if (st.tab !== 'ctrl') v.push({ label: 'Controllo inventario', valore: function () { show('ctrl'); } });
    v.push({ label: 'Apri la spesa', valore: function () { show('spesa'); } });
    v.push({ label: 'Cosa cucino?', valore: apriRicette });
    return v;
  }
  function fabAperto() { return !!document.querySelector('#scheda:not([hidden]),#offscheda,#etichetta,#chat-ai,#ricette,#pick,#coda-foglio'); }
  function tastieraAperta() {
    var a = document.activeElement, t = a && a.tagName;
    if (t === 'TEXTAREA' || t === 'SELECT' || (t === 'INPUT' && !/^(checkbox|radio|button|submit|file|range|color)$/.test(a.type))) return true;
    var vv = window.visualViewport; return !!(vv && vv.height < window.innerHeight * 0.78);
  }
  function fabAggiorna() {
    var f = $('fab'); if (!f) return;
    f.hidden = !(FAB_SCHEDE.indexOf(st.tab) >= 0) || fabAperto() || tastieraAperta();
    document.body.classList.toggle('con-fab', !f.hidden);
  }
  function fabInit() {
    var f = $('fab'); if (!f) return;
    f.addEventListener('click', function () {
      if (st.ro) { /* anche in sola lettura le azioni di navigazione servono */ }
      vibra('tic');
      scegli('Cosa vuoi fare?', fabVoci(), function (fn) { fn(); });
      var p = $('pick'); if (p) p.classList.add('azioni');
    });
    ['focusin', 'focusout'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(fabAggiorna, 60); }); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fabAggiorna);
    new MutationObserver(fabAggiorna).observe(document.body, { childList: true });
    var sc = $('scheda'); if (sc) new MutationObserver(fabAggiorna).observe(sc, { attributes: true, attributeFilter: ['hidden'] });
    fabAggiorna();
  }

  /* ---------- avvio ---------- */
  function init() {
    api('GET', 'api/config').then(function (c) { st.ro = !c || c.sola_lettura !== false; st.ai = !!(c && c.ai); st.shortcut = (c && c.shortcut_spesa) || 'Spesa AppSheet'; var ex = document.getElementById('esci'); if (ex) ex.hidden = !(c && c.diretto); }).catch(function () { st.ro = true; });
    window.addEventListener('resize', setStk); window.addEventListener('load', setStk);
    buildNav(); swipeNav(); diagnosiGesti(); buildSeg('tipo', TIPI, 'tipo'); buildSeg('luogo', LUOGHI, 'luogo'); buildChips(); setQta(1);
    $('qm').addEventListener('click', function () { setQta(st.qta - 1); });
    $('qp').addEventListener('click', function () { setQta(st.qta + 1); });
    $('scan').addEventListener('click', startScan); $('sc-close').addEventListener('click', closeScheda); buildFiltriProd(); $('prod-chiudi').addEventListener('click', function () { tuttiProd(false); }); $('prod-apri').addEventListener('click', function () { tuttiProd(true); }); $('qp2').addEventListener('input', renderProd); $('sc-mov').addEventListener('click', function () { var bc = st.schedaBc; closeScheda(); show('mov'); if (bc) { $('bc').value = bc; lookup(); } }); document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('scheda').hidden) closeScheda(); }); $('scanfile').addEventListener('change', function (e) { scanPhoto(e.target.files[0]); }); $('scanstop').addEventListener('click', stopScan);
    $('cancel').addEventListener('click', function () { stopScan(); resetForm(); });
    $('f').addEventListener('submit', save);
    var dbt;
    $('bc').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); lookup().then(function () { (st.known === false ? $('pr') : $('save')).focus(); }); } });
    $('prod-tipo').addEventListener('click', function () { prodTipo = ''; renderProd(); });
    $('imp-btn').addEventListener('click', function () { show('imp'); });
    $('back').addEventListener('click', function () { show($('back').dataset.dest || 'imp'); });
    $('bc').addEventListener('input', function () { clearTimeout(dbt); setKnown(null); if (/^\d{8,24}$/.test($('bc').value.trim()) || isPers($('bc').value.trim().toUpperCase())) dbt = setTimeout(lookup, 450); });
    $('bc').addEventListener('change', lookup);
    $('scad-foto').addEventListener('click', function () { $('scad-file').click(); });
    $('scad-file').addEventListener('change', function () {   // foto della scadenza: l'AI propone la data, la confermi tu salvando
      var f = $('scad-file').files && $('scad-file').files[0]; if (!f) return;
      var b = $('scad-foto'); b.disabled = true; note($('scad-nota'), 'Leggo la scadenza…');
      resizeImage(f).then(function (img) { var fd = new FormData(); fd.append('file', img, 'scadenza.jpg'); return api('POST', 'api/scadenza/foto', undefined, undefined, fd); })
        .then(function (r) {
          if (r && r.data) {
            $('scad').value = r.data; var p = r.data.split('-');
            note($('scad-nota'), 'Letto «' + (r.testo || '?') + '» → ' + p[2] + '/' + p[1] + '/' + p[0] + (r.mese_solo ? ' (solo mese: ho messo l\'ultimo giorno)' : '') + '. Controlla prima di salvare.', r.sicurezza < 0.6 || r.mese_solo ? 'warn' : 'ok');
          } else note($('scad-nota'), 'Non riesco a leggere la scadenza: inquadra meglio la data o scrivila a mano.', 'warn');
        }).catch(function (e) { note($('scad-nota'), 'Lettura non riuscita: ' + e.message, 'warn'); })
        .then(function () { b.disabled = false; $('scad-file').value = ''; });
    });
    $('mio-cod').addEventListener('click', function () {   // un codice personale nuovo (PERS…): va nel campo, l'etichetta si può salvare subito
      var b = $('mio-cod'), nome = $('pr').value.trim(); b.disabled = true;
      api('POST', 'api/codici/nuovo', { nome: nome }).then(function (v) {
        $('bc').value = v.codice; setKnown(null); lookup();
        toast('Codice creato: ' + v.codice);
        if (window.mostraEtichettaStampante) window.mostraEtichettaStampante(v.codice, api, toast);
      }).catch(function (e) { toast('Codice non creato: ' + e.message, true); }).then(function () { b.disabled = false; });
    });
    $('file').addEventListener('change', function () {
      var f = $('file').files[0]; if (!f) return;
      resizeImage(f).then(function (b) { st.fotoBlob = b; var p = $('prev'); p.src = URL.createObjectURL(b); p.hidden = false; aggiornaFotoBtn(); });
    });
    $('fileretro').addEventListener('change', function () {
      var f = $('fileretro').files[0]; if (!f) return;
      resizeImage(f).then(function (b) { st.fotoRetro = b; var p = $('prevr'); p.src = URL.createObjectURL(b); p.hidden = false; aggiornaFotoBtn(); });
    });
    $('q').addEventListener('input', renderStock);
    show('mov'); reteInit(); fabInit();
    (function () {   // collegamento diretto allo scanner: ?scan=1 o #scan, anche dall'indirizzo del pannello di Home Assistant (stessa origine)
      function chiede(w) { try { return /(^|[?&#])scan(=1|=true)?($|&)/.test(w.location.search + w.location.hash) || /scan/.test(w.location.hash); } catch (e) { return false; } }
      if (chiede(window) || chiede(window.parent)) setTimeout(function () { try { startScan(); } catch (e) { /* ok */ } }, 400);
    })();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  init();
})();
