# Inventario Casa

Interfaccia dell'inventario domestico dietro Home Assistant. Legge e scrive il foglio Google indicato nelle opzioni.

## Opzioni obbligatorie
- **sheet_id**: ID del foglio Google (può restare vuoto se usi `crea_foglio`).
- **service_account_json**: chiave del service account che ha accesso al foglio.
- **sola_lettura**: se attiva, l'app non scrive nulla.

## Primo avvio: creare il foglio (dalla 0.14.0)
Se non hai ancora il foglio, attiva **crea_foglio** e lascia **sheet_id** vuoto. All'avvio l'app crea «Inventario Casa» su Google Drive con tutte le schede (movimenti, prodotti, categorie, ai_tipi, alias, location, bozze, ai_prodotti, ai_categorie, log_ai) e le intestazioni giuste.
- **drive_folder_id**: cartella di Drive dove metterlo. Conviene indicarne una condivisa con il service account (il foglio eredita la condivisione); senza cartella nasce nello spazio del service account.
- **condividi_con**: il tuo indirizzo Google, per vedere e modificare il foglio (come editor).
- L'indirizzo del foglio compare nel registro dell'app. L'ID resta salvato: ai riavvii l'app riusa lo stesso foglio. Se vuoi, copialo in **sheet_id** e spegni **crea_foglio**.
- Se `sheet_id` è indicato ma il foglio non esiste più (risposta 404 di Google), l'app ne crea uno nuovo; per errori di rete o di permessi non fa nulla.
- Le categorie partono vuote: aggiungile dall'app o nel foglio «categorie».

## Opzioni facoltative
- **shared_code**, **url_sicuro**: codice di accesso, indirizzo sicuro per la fotocamera. **drive_folder_id** non serve più: le foto dei prodotti nuovi non si salvano.

## AI per i prodotti nuovi (dalla 0.4.0)
- **gemini_api_key**: chiave Google Gemini. Con la chiave, per un prodotto nuovo l'app suggerisce categoria, sottocategoria e tipo; li rivedi e salvi. Senza chiave i menu restano vuoti.
- **gemini_modello**, **gemini_modello_riserva**: modelli da usare (vuoti = quelli del motore: gemini-3.5-flash-lite e gemini-3.1-flash-lite).
- Un tipo nuovo entra in `ai_tipi` come DA_APPROVARE con scorta minima 0: lo trovi nel tab «Da fare».

## Ricerca del codice: servizi a chiave (ripiego)
Open Food Facts e gli altri database aperti non richiedono chiavi. Se inserisci una chiave, il servizio viene interrogato dopo di quelli:
**barcodelookup_key**, **upcdatabase_key**, **goupc_token**, **spoonacular_key**, **nutritionix_app_id** + **nutritionix_app_key**, **edamam_app_id** + **edamam_app_key**, **icecat_shop** + **icecat_api_token**, **gs1_api_url** + **gs1_api_key**.
Sempre attivi e senza chiave, subito dopo i quattro Open*Facts: FoodRepo, OpenGTINDB, Datakick (e gtinsearch), Open Beer DB, OpenLibrary e Google Books (solo ISBN), OpenFDA.
Chiavi facoltative che alzano i limiti: **google_books_key**, **openfda_key**.
Un servizio a chiave senza tutte le sue chiavi viene saltato. Le chiavi restano sul server e non vengono mai mostrate nell'app né scritte nei log.

## Lista della spesa su iPhone (dalla 0.6.0)
Nella pagina Spesa il pulsante «Aggiungi alla lista della spesa di iOS» manda a Promemoria tutte le voci da comprare che non hai ancora spuntato nel carrello, una per riga.
- **shortcut_spesa**: nome del comando rapido da avviare (default «Spesa AppSheet»).
- Su iPhone e iPad l'app apre il comando rapido con l'elenco come testo in ingresso. Su altri dispositivi apre il foglio di condivisione, oppure copia l'elenco negli appunti.

Per creare il comando rapido (una volta sola, app Comandi):
1. Nuovo comando, chiamalo «Spesa AppSheet» (o il nome che hai messo in **shortcut_spesa**).
2. Azione «Dividi testo» sull'input del comando, separatore «A capo».
3. Azione «Ripeti con ciascun elemento» sul risultato.
4. Dentro la ripetizione: «Aggiungi nuovo promemoria» con titolo = «Elemento ripetuto», lista = «Spesa».
5. Nelle impostazioni del comando, attiva «Accetta input» di tipo testo.
La prima volta iOS chiede il permesso di eseguire il comando dall'app.

## Accesso
Due strade. **Home Assistant (ingress):** il login è quello di Home Assistant. **Porta diretta 8099** (anche da internet con Tailscale Funnel, dalla 0.34.0 rinforzata): serve `shared_code` di almeno 8 caratteri, meglio una frase lunga. Senza codice, o con un codice più corto, la porta diretta è spenta.
- Dopo 5 codici errati lo stesso visitatore è bloccato 15 minuti. Dietro Tailscale l'indirizzo reale si legge da `X-Forwarded-For`, ma solo se la richiesta arriva da un proxy interno (loopback o rete 172.16.0.0/12; si cambia con la variabile `ACCESSO_PROXY_IPS`).
- Se molti indirizzi sbagliano insieme, ogni errore costa un'attesa crescente: chi prova a indovinare viene frenato, la famiglia non viene bloccata.
- Per un Funnel su un'altra porta di Tailscale (443 è già di Home Assistant se `share_homeassistant: funnel`): `docker exec addon_a0d7b954_tailscale /opt/tailscale funnel --bg --https=8443 http://localhost:8099`.

## Arricchimento notturno e traduzione (dalla 0.8.0)
Opzioni: `arricchimento_notturno` (acceso/spento, di default spento), `arricchimento_ora` (es. 03:00, ora italiana), `arricchimento_max` (prodotti per notte, 60). Funziona solo se `sola_lettura` e spento. Riempie solo i campi vuoti, non cambia nulla se non trova il codice (lo riprova dopo 30 giorni), traduce in italiano i testi lunghi con Gemini. Prima di accenderlo spegni `startNightlyFullEnrich` nello script Google. Il rapporto dell'ultimo giro e in `GET /api/arricchimento`.

## Scadenze e avviso

Nel carico c'e il campo **Scadenza** (facoltativo): la data finisce nella colonna `Scadenza` dei movimenti. I prodotti si consumano a partire da quelli che scadono prima; spostando un prodotto da Casa a Cantina (o cambiando categoria) la scadenza lo segue. In **Da fare** compare la sezione *Scadenze* con i prodotti scaduti o in scadenza.

Per ricevere una notifica sul telefono imposta nelle opzioni: `scadenza_notifica` (il servizio notify di Home Assistant, per esempio `mobile_app_il_mio_telefono`: lo trovi in Strumenti per sviluppatori › Azioni, cercando «notify»), `scadenza_giorni` (anticipo, 7 di default) e `scadenza_ora` (08:00 di default, ora italiana). Arriva al massimo una notifica al giorno e solo se c'e qualcosa da dire. In Impostazioni › *Avviso scadenze* c'e il pulsante **Invia notifica di prova**. Serve riavviare l'app dopo aver cambiato le opzioni (l'accesso a Home Assistant e gia incluso).

## Modelli per compito (dalla 0.16.0)
`gemini_modello` è il modello leggero (classificare, tradurre); `gemini_modello_riserva` subentra se non risponde. `gemini_modello_potente`, facoltativo, è per i compiti che richiedono più giudizio: ricerca sul web, foto, punteggi e riciclo, controllo delle categorie. Se è vuoto, tutti i compiti usano il modello normale. Un modello più capace di solito risponde più lentamente: usalo se preferisci la precisione alla rapidità.

## Ricerca sul web (dalla 0.18.0)
Per i codici che nessun archivio conosce e per punteggi e riciclo, l'app cerca sul web per conto suo e passa i risultati a Gemini da leggere (Gemini non deve avere lo strumento di ricerca Google). Senza chiavi usa DuckDuckGo, che funziona ma può essere limitato; per più stabilità imposta una chiave facoltativa: `brave_search_key`, `serper_key` o `tavily_key` (la prima disponibile vince; i piani gratuiti e i limiti vanno verificati sui rispettivi siti). In Impostazioni › «Uso dell'AI» il pulsante «Prova la ricerca web» mostra quale fonte usa e se risponde.

## AI: uso, memoria e regole (dalla 0.15.0)
Dalla 0.17.0: «Suggerisci dai miei dati» propone regole ricavate dal catalogo e dalle tue correzioni (soglie: almeno 3 prodotti e 80% nello stesso posto, oppure 2 correzioni uguali), e «Controlla i modelli disponibili» verifica quali modelli Gemini risponde il tuo account.
In Impostazioni: **Regole della casa** (frasi che l'AI rispetta nelle classificazioni, salvate nel foglio «regole»; servono `sola_lettura` spenta per aggiungerle o toglierle) e **Uso dell'AI** (richieste, errori, tempi e come hai trattato le proposte). Le risposte ripetute restano in memoria 30 giorni per non richiamare Gemini inutilmente; il pulsante «Svuota la memoria» le toglie. I conteggi sono in `/data` e non contengono chiavi né testi dei prodotti.

## Riordino del foglio

Impostazioni › *Riordino del foglio* (con `sola_lettura` spenta; due tocchi). È un riordino profondo, pensato per quando AppSheet non serve più:

- elimina i fogli solo di calcolo di AppSheet (`Stock_ByLoc`, `lista_spesa`, `spesa_menu`, `spesa_tipo`, `BARCODES`, `RESULTS`, `coda`); `FALLBACK_SOURCES` contiene dati e resta nascosto;
- elimina le colonne calcolate da AppSheet (prodotti: `Quantità`, `Scorta Minima`, `Giacenza Attuale`, `Location Default`; movimenti: `ID_INGRESSO`);
- sposta nel foglio `archivio` le righe chiuse (bozze inserite o scartate, proposte AI già applicate o senza modifica);
- aggiunge a `categorie` le coppie categoria/sottocategoria usate dai prodotti e a `ai_tipi` i tipi dei prodotti che non hanno una riga (scorta 0);
- mette in ordine schede e colonne, fissa le intestazioni, aggiunge filtri, formato data per la scadenza e menu a tendina.

Prima fai una copia di sicurezza del foglio su Drive: ripristina tutto. L'operazione si può ripetere.

Opzione `traduzione_all_avvio`: accendila una volta (con `sola_lettura` spenta) e riavvia l'app per tradurre i testi gia presenti; poi rispegnila.

## Risposte a voce (dalla 0.9.0)
Opzione `voce_token` (una parola d'ordine a tua scelta, almeno 8 caratteri; si può passare anche nell'intestazione `X-Token`, meglio dell'indirizzo): accende `GET /voce/manca` e `GET /voce/cerca?q=...&t=TOKEN`, che rispondono con una frase pronta ({"testo": "..."}). Da Home Assistant: file in `home_assistant/` (pacchetto `inventario_voce.yaml` e frasi `inventario_frasi_it.yaml`). Senza token il servizio e spento.

## Accesso per chi non e amministratore (dalla 0.9.5)
Home Assistant non apre le app agli utenti non amministratori. La porta diretta 8099 e quindi di nuovo pubblicata:
- imposta `shared_code` (il codice di famiglia, cambiabile quando vuoi) e riavvia l'app;
- in rete di casa: `http://IP-DI-HOME-ASSISTANT:8099` (senza https la fotocamera non parte: il codice si digita);
- con la fotocamera (https) via Tailscale: da una shell sul Tailscale di Home Assistant, `/opt/tailscale serve --bg --https=8443 localhost:8099`; poi `https://homeassistant-1.tail5d3791.ts.net:8443`. La persona deve avere Tailscale e accesso alla tua rete Tailscale.

## Condividere i prodotti su Open Food Facts
L'app controlla (una volta al giorno, con solo letture) quali prodotti del catalogo non sono ancora su Open Food Facts o sui progetti fratelli: **Open Pet Food Facts** (cibo per animali), **Open Products Facts** (prodotti per la casa e detersivi), **Open Beauty Facts** (cosmetici e igiene). Se ce ne sono, nella barra compare la scheda «Condividi»; se non c'è niente da inviare la scheda non si vede.
- Spunta i prodotti, scegli (se serve) il sito giusto e premi «Invia selezionati»: partono nome, marca, confezione e la tua foto, se l'hai scattata (puoi aggiungerla dalla scheda). I rifiutati restano nell'elenco.
- «Non proporre più» toglie i prodotti scelti dall'elenco per sempre.
- Servono le opzioni `off_utente` (il nome utente, non l'email) e `off_password`. Restano sul server e vanno solo ai siti Open*Facts. Verifica che il tuo account valga anche sui siti fratelli: se non entra, registrati anche lì.
- La foto scattata per un codice nuovo resta nell'app solo finché il prodotto non è inviato o scartato.
- **Completare i dati:** l'app parte dal codice a barre (archivi dei codici e ricerca sul web), l'AI legge i risultati e compila nome esatto, marca, confezione, ingredienti e valori nutrizionali, solo se compaiono davvero. Tocca il nome di un prodotto per vedere e correggere tutto ciò che verrà inviato; le tue correzioni non vengono mai sovrascritte.
- **Foto del retro (facoltativa):** nella scheda del prodotto puoi aggiungere anche la foto del retro della confezione: l'AI legge l'etichetta (ingredienti e valori per 100 g) e questi dati valgono più della ricerca sul web. La foto parte con il prodotto. Le immagini trovate online non vengono mai inviate (diritti d'autore): serve la tua foto.

## Aspetto iPhone, indice A-Z e vibrazione
L'app segue lo stile delle app di iPhone (modello: Musica). Negli elenchi alfabetici (Prodotti e Condividi) trascina il dito sulle lettere a destra per saltare alla lettera. La vibrazione leggera si spegne in Impostazioni › «Aspetto e vibrazione».

## Differenze con Open Food Facts
Per i prodotti già presenti su Open Food Facts, in «Da fare» compaiono schede «Open Food Facts · differenze»: scegli campo per campo se usare il valore di Open Food Facts nel tuo foglio, mandare il tuo a Open Food Facts (solo dove lì è vuoto) o lasciare com'è. Niente viene scritto prima della tua conferma.


## I miei codici (PERS)
Per prodotti senza codice a barre (fatti in casa, sfusi) crei un codice nel formato `PERS` + 9 cifre casuali. Non viene mai cercato su Open Food Facts o altre banche dati: la scheda si compila a mano e la foto del fronte non serve. L'AI può suggerire categoria e tipo solo dopo, con il pulsante dedicato. L'etichetta per la stampante riporta il codice in un QR.

## Controllo inventario (dalla 0.35.0)
Schermata «Controllo», che si apre dal pulsante «Apri l'inventario» in cima alle Impostazioni: elenco dei prodotti per categoria e sottocategoria (con totale pezzi), la tipologia sotto il nome, con − e +. Un tocco cambia il numero; dopo 1,2 secondi parte un solo Carico o Scarico con la differenza. Tocca il numero per scrivere il conteggio reale. Filtri: Tutti, Casa, Cantina, Sotto scorta.

## Controlli sui tipi nella revisione (dalla 0.36.0)
La revisione a tappeto segnala, oltre ai tipi quasi uguali già noti: refusi (un tipo che somiglia a un altro o alle parole del nome dei suoi prodotti), tipi sparsi in più sottocategorie, categorie quasi uguali (solo l'emoji cambia) e molti tipi con un solo prodotto. Si lancia da Impostazioni → Revisione a tappeto; ogni correzione resta una proposta finché non la approvi.


## Ponte con Home Assistant (per l'app esterna)
Permette a un'interfaccia esterna (per esempio su GitHub Pages) di usare questa app passando dal login di Home Assistant (OAuth, con la tua verifica in due passaggi), **senza aprire la porta 8099**. Schema: interfaccia esterna → websocket di Home Assistant (utente autenticato) → integrazione «Inventario Casa» → rete interna → questa app, con un'intestazione segreta.

**Installazione passo-passo**
1. Aggiorna questa app (serve la mappa `share`, già inclusa).
2. Installa e avvia l'app **«Ponte Home Assistant»** (stesso repository). Crea il token segreto e copia l'integrazione in `custom_components`; nei log leggi i passi successivi e poi si ferma da sola.
3. **Riavvia Home Assistant.**
4. Impostazioni → Dispositivi e servizi → Aggiungi integrazione → **Inventario Casa**. Il nome host predefinito dell'app è `ddecf2a3-inventario-casa`: cambialo solo se l'app ha un altro indirizzo interno.
5. Apri l'interfaccia esterna e accedi con Home Assistant.

**Sicurezza**
- **Chi può usarlo:** qualsiasi utente autenticato di Home Assistant, anche non amministratore (l'inventario è per tutta la famiglia). Chi ha un account può leggere e, se `sola_lettura` è spenta, modificare l'inventario. `sola_lettura` e le altre protezioni restano valide.
- **Dove sta il token:** in `/share/inventario_casa/ponte_token` (permessi 600, 48 caratteri casuali). Questa app lo legge in sola lettura; non compare mai nei log né nelle risposte. L'app accetta il token solo da indirizzi di rete interna (mai da internet, mai con `X-Forwarded-For`); un token sbagliato conta come codice errato nel blocco dei tentativi.
- **Come ruotarlo:** nell'app «Ponte Home Assistant» accendi `ruota_token`, avviala, poi spegni l'opzione. Il vecchio token smette di valere subito, senza riavviare nulla. Senza questa opzione un token esistente non viene mai sovrascritto.
- Il ponte inoltra solo percorsi `api/…`, con metodi GET, POST, PUT, DELETE, al massimo 3 MB per richiesta e risposta, senza cookie né altre intestazioni.

## App esterna su GitHub Pages
Una copia dell'interfaccia, pubblicata su GitHub Pages, che parla con l'add-on passando da Home Assistant (il «ponte», vedi la sezione precedente). Pages ospita **solo il codice**: l'inventario, le foto e i dati restano su Home Assistant. Il login è quello di Home Assistant, quindi vale anche la verifica in due passaggi.

**Cosa serve:** Home Assistant raggiungibile da Internet con un indirizzo **https** (per esempio https://casa.esempio.it) e l'integrazione «Inventario Casa» installata (il ponte).

**1. Abilitare Pages (una volta, lo fai tu su GitHub)**
- Nel repository: Settings → Pages → Source: **GitHub Actions**.
- Alla successiva modifica di `inventario_casa/app/static/**`, `pages/**` o `tools/build_pages.py` sul ramo `main` parte il flusso «Pubblica app esterna (GitHub Pages)»; si può avviare anche a mano da Actions → «Run workflow».
- L'indirizzo risultante è `https://<utente>.github.io/<nome-repo>/` (compare in Settings → Pages e nel riepilogo del flusso).

**2. Primo accesso**
- Apri l'indirizzo di Pages. La pagina chiede l'indirizzo di Home Assistant: scrivilo con https, senza percorso. Viene ricordato solo in questo browser.
- «Continua» ti porta al login di Home Assistant; al ritorno l'app si apre da sola. I gettoni di accesso restano nel browser (localStorage di Pages), si rinnovano da soli e vanno solo al tuo Home Assistant.
- Per cambiare indirizzo o uscire: apri l'indirizzo di Pages con `?esci=1` in fondo.

**3. Installazione sul telefono**
- iPhone: Safari → Condividi → «Aggiungi alla schermata Home». Android: Chrome → menu → «Installa app».

**Messaggi e problemi**
- «Il ponte con Home Assistant non risponde: installa l'integrazione «Inventario Casa»»: manca il ponte (o Home Assistant non è stato riavviato dopo averlo installato).
- «Home Assistant non è raggiungibile»: controlla indirizzo https, connessione e che dall'esterno il sito di Home Assistant si apra.
- «Accesso scaduto»: tocca «Accedi con Home Assistant». Succede se l'accesso viene revocato dal profilo utente di Home Assistant.
- «Foto troppo grande per l'accesso esterno»: il ponte accetta al massimo circa 3 MB; l'app ridimensiona già le foto, riprova con una foto più piccola.
- Le richieste lunghe (come l'analisi con AI) hanno un limite di 110 secondi.

## Layout e uso senza rete

- **Tema**: segue il telefono (chiaro o scuro). Il tema scuro usa superfici a livelli: sfondo, card, campi e tasti secondari sono tre blu sempre più chiari. L'accento resta il rosso.
- **Pulsante «+»** (solo telefono): in Stock, Prodotti e Controllo compare in basso a destra, sopra la barra delle schede. Apre le azioni rapide: Carico / scarico, Nuovo prodotto, Foto della scadenza, Controllo inventario, Apri la spesa. Sparisce quando è aperta la tastiera o un foglio.
- **Fogli dal basso**: scheda prodotto, menu di scelta e simili hanno la maniglia in alto. Si chiudono trascinando verso il basso (o con Esc, o con il loro pulsante). Se il contenuto è scorso, il trascinamento non chiude: prima si torna in cima.
- **Senza rete**: compare il banner «Senza rete» con il numero di azioni in coda. Si possono fare, anche senza connessione, i movimenti di carico e scarico di prodotti già noti (dal modulo +/-, dalle righe di Stock e Prodotti, dalla Spesa) e il Controllo inventario con + e −. Le azioni restano nel telefono, anche chiudendo l'app, e partono da sole, in ordine, quando torna la rete.
- **Azioni in attesa**: tocca «Vedi» nel banner per l'elenco. Ogni azione si può scartare. Se al rinvio il server la rifiuta (errore, non assenza di rete), l'azione viene tolta e compare un avviso.
- Tutto il resto richiede la rete e lo dice chiaramente («Serve la rete»): nuovo prodotto con foto, AI, stampa, impostazioni.
- **Vibrazione leggera** su carico/scarico confermato, annulla, apertura del «+» e chiusura di un foglio. Si spegne in Impostazioni › Aspetto e vibrazione. Su iPhone dipende dal sistema.
- Limite noto: se l'app viene chiusa e riaperta senza connessione, la pagina può non aprirsi (non c'è una copia offline dell'app). Le azioni in coda restano e partono alla prima apertura con rete.

## Cosa cucino? e Finiranno presto (dalla 0.39.0)
- **Cosa cucino?** (in Stock e nel pulsante «+»): l'AI propone fino a 3 ricette con quello che hai in casa e in cantina, partendo da ciò che scade prima, e indica cosa manca. I pezzi già scaduti non vengono proposti. Serve `gemini_api_key`; a Gemini vanno solo nomi dei prodotti, quantità e giorni alla scadenza, più la preferenza che scrivi e le «Regole della casa». Nel foglio non si scrive nulla. Le ricette sono suggerimenti: controlla allergeni e stato degli alimenti.
- **Spesa › Finiranno presto:** i tipi che, al ritmo degli scarichi degli ultimi 90 giorni, finiranno entro circa 10 giorni.
