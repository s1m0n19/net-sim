# Architettura

**Stato:** descrive il codice al 18 dicembre 2026. Le parti non ancora realizzate sono indicate come *previste*.

L'app è divisa in due parti che non si mescolano: un **motore di simulazione**, che contiene tutta la logica di rete, e un'**interfaccia**, che lo mostra e lo comanda. Il motore non sa di essere disegnato su uno schermo.

```
┌──────────────────────────────────────────────────────────┐
│ Interfaccia (Svelte)                                     │
│   Topologia      Pannelli              Terminali         │
└──────────────┬───────────────────────────▲───────────────┘
               │ azioni dell'utente        │ tracce e stato
┌──────────────▼───────────────────────────┴───────────────┐
│ Motore di simulazione (TypeScript puro)                  │
│   Dispositivi    Protocolli            Coda degli eventi │
└──────────────────────────────────────────▲───────────────┘
                                           │ apri e salva          
          ┌────────────────────────────────┴────┐
          │ File della rete (JSON)              │
          └─────────────────────────────────────┘
```

Questa separazione serve a tre cose:

- **Leggibilità.** Chi studia ARP apre un file che parla solo di ARP, senza codice grafico in mezzo (requisito NF-5).
- **Verificabilità.** Il motore si prova con test automatici, senza aprire il browser (NF-6).
- **Sostituibilità.** Stile grafico e disposizione dei pannelli possono cambiare senza toccare la logica (NF-7).

## Tecnologie

| Parte | Scelta | Motivo |
| --- | --- | --- |
| Linguaggio | TypeScript 6 | I tipi descrivono in modo esplicito frame, pacchetti e tabelle. La versione 7 non è ancora supportata da `svelte-check` |
| Motore | TypeScript senza librerie esterne | È la parte da leggere in classe: nulla da imparare oltre al linguaggio |
| Interfaccia | Svelte 5 | I componenti somigliano a HTML, CSS e JavaScript, già noti agli studenti |
| Topologia | SVG | Nitido a qualsiasi zoom; adeguato ai 50 dispositivi previsti |
| Costruzione | Vite | Produce un sito statico |
| Test | Vitest | Stessa configurazione di Vite |
| Offline | *Previsto* (rilascio 2): service worker generato da `vite-plugin-pwa` | Renderà il sito installabile e utilizzabile senza rete |

## Regola di dipendenza

Il motore non importa mai nulla dall'interfaccia, dal browser o da Svelte. L'interfaccia importa dal motore.

In pratica, dentro `src/engine/` sono vietati `document`, `window`, `setTimeout`, `Date.now()` e `Math.random()`. Il tempo è quello simulato, gestito dal simulatore. Ne deriva che la simulazione è **deterministica**: la stessa rete con le stesse azioni produce sempre gli stessi eventi, nello stesso ordine. I test sono ripetibili e una lezione preparata a casa si svolge in aula allo stesso modo.

## Come comunicano le due parti

1. L'interfaccia invia al motore un'**azione** con `Simulator.dispatch()`. Le azioni sono di tre tipi: traffico (`ping` e `tracert`, più `resolve-address` che serve solo ai test), guasti (staccare un cavo, spegnere un dispositivo) e modifiche alla rete.
2. L'interfaccia fa avanzare il tempo con `Simulator.step()`.
3. Entrambe le chiamate restituiscono le **tracce** di ciò che è successo: frame inviati, ricevuti e scartati, tabelle cambiate, pacchetti a cui un host ha rinunciato, esiti dei ping.
4. L'interfaccia legge lo stato del simulatore e lo copia in una propria variabile, che è ciò che la pagina disegna. Non osserva il simulatore e non ne modifica mai lo stato direttamente.

Anche le modifiche alla rete sono azioni: aggiungere un dispositivo, collegare due porte, cambiare un indirizzo. L'interfaccia le usa per posare, collegare, rinominare, configurare ed eliminare. Pannello grafico e CLI passano dalle stesse azioni, ed è questo che li tiene sincronizzati (requisito CFG-5).

## Struttura delle cartelle

```
net-sim/
├── SPEC.md                    requisiti, decisioni, stato di avanzamento
├── README.md                  come avviare e provare l'app
├── CLAUDE.md                  regole di lavoro per Claude Code
├── wrangler.jsonc             come Cloudflare pubblica il sito e le anteprime (D-99)
├── docs/                      questa documentazione
├── demo/                      le tre demo per l'open day (storia, rete viva, postazione), fuori dall'app: usano il motore, non l'interfaccia (D-175)
├── examples/                  reti di esempio: due-pc, lan-switch, anello-switch, due-lan-router, tre-reti-due-router, vlan-due-gruppi, vlan-esercitazione, trunk-due-switch, trunk-esercitazione (guida per il docente in docs/esercitazioni.md)
├── src/
│   ├── main.ts                avvio della pagina
│   ├── engine/                motore di simulazione, senza dipendenze
│   │   ├── model/             addresses.ts, frames.ts, network.ts, ip-config.ts, router-config.ts, tables.ts, vlans.ts, trunks.ts, subinterfaces.ts
│   │   ├── protocols/         arp.ts, ipv4.ts, icmp.ts, routing.ts
│   │   ├── devices/           host.ts (con host-output, host-sending, host-ping), switch.ts,
│   │   │                      router.ts (con router-sending, router-ping), echo-series.ts
│   │   ├── launching.ts       che cosa fa un dispositivo quando gli si chiede un ping o un tracert
│   │   ├── simulator.ts       coda degli eventi, tempo, azioni
│   │   ├── delivery.ts        consegna di un frame a host, switch e router; attese scadute
│   │   ├── events.ts          ciò che sta in coda: arrivi di frame e scadenze
│   │   ├── traces.ts          le tracce: la registrazione di ciò che è successo
│   │   ├── faults.ts          guasti e segnale: cavo staccato, dispositivo spento
│   │   ├── storm.ts           come si riconosce una tempesta di broadcast
│   │   ├── editing.ts         modifiche alla rete: aggiungere, togliere, collegare, configurare
│   │   ├── duplicating.ts     duplicare un dispositivo, con l'indirizzo libero successivo
│   │   ├── port-editing.ts    accendere e spegnere una porta di switch o un'interfaccia di router
│   │   ├── router-editing.ts  modifiche a un router: indirizzi delle interfacce e rotte statiche
│   │   ├── vlan-editing.ts    VLAN di uno switch: crearle, rinominarle, eliminarle, spostare le porte
│   │   ├── trunk-editing.ts   porte trunk: modo access o trunk, VLAN nativa, VLAN consentite
│   │   ├── subinterface-editing.ts  sottointerfacce dei router: crearle, toglierle, sceglierne la VLAN
│   │   ├── network-changes.ts le stesse modifiche a simulazione in corso
│   │   ├── snapshot.ts        fotografia della configurazione, per annullare e ripristinare
│   │   └── actions.ts         le azioni accettate dal motore
│   ├── storage/
│   │   ├── load.ts            lettura dei file di rete
│   │   ├── save.ts            scrittura dei file di rete
│   │   ├── tables-file.ts     le tabelle ARP e MAC nel file, da leggere e da scrivere
│   │   ├── vlans-file.ts      le VLAN degli switch nel file (formato 3), da leggere e da scrivere
│   │   ├── trunks-file.ts     le porte trunk nel file (formato 4), da leggere e da scrivere
│   │   ├── annotations-file.ts riquadri e note del disegno: il tipo, e come stanno nel file
│   │   ├── fields.ts          i controlli sui singoli campi di un file
│   │   ├── migrations.ts      le versioni del formato, e il passaggio dall'una all'altra
│   │   ├── browser-files.ts   scelta, lettura e scrittura di un file nel browser
│   │   └── recovery.ts        la copia di recupero del lavoro non salvato, nel browser
│   ├── shell/
│   │   ├── windows.ts         prompt dei comandi degli host: da testo a comando, da risultato a testo
│   │   └── ios/               la CLI in stile IOS di router e switch (vedi cli.md)
│   │       ├── modes.ts           le modalità e i loro prompt
│   │       ├── grammar.ts         di che cosa è fatto un comando: parole chiave, argomenti, albero
│   │       ├── commands.ts        l'albero dei comandi, scritto come dati
│   │       ├── interface-names.ts nomi delle interfacce: brevi, per esteso, abbreviati
│   │       ├── parser.ts          dalla riga al comando: abbreviazioni ed errori
│   │       ├── help.ts            il punto interrogativo e il tasto Tab
│   │       ├── interpreter.ts     il punto d'ingresso: riga e modalità in entrata, esito in uscita
│   │       ├── configure.ts       dai comandi di configurazione alle azioni del motore, con i rifiuti di IOS
│   │       ├── show.ts            i comandi show: configurazione e tabelle, scritte come le scrive IOS
│   │       └── ping.ts            ping e traceroute dal router: dagli esiti al testo
│   └── ui/                    l'interfaccia, descritta in interfaccia.md
│       ├── App.svelte         l'ossatura della schermata
│       ├── session.svelte.ts  la rete aperta: unico punto di contatto con il simulatore;
│       │                      è fatta di otto strati (session-core, -file, -demo, -history,
│       │                      -editing, -annotations, -router, -cli)
│       ├── view.ts            prepara ciò che il disegno mostra (tipi in view-types.ts,
│       │                      testo degli eventi in event-text.ts)
│       ├── presentation.ts    modalità presentazione e scorciatoie
│       ├── preferences.svelte.ts  tema, etichette, pannelli aperti
│       ├── theme/             colori, caratteri, sagome dei dispositivi
│       └── layout/  topology/  panels/  strip/  simulation/
└── tests/
    ├── engine/                un file per argomento, più builders.ts con le reti di prova
    ├── shell/                 comandi del prompt e loro output
    ├── storage/               lettura e scrittura dei file
    ├── ui/                    logica dell'interfaccia: disegno, orologio, modifiche, cronologia
    └── e2e/                   la pagina intera in un browser vero (Playwright)
```

Gli interpreti di `src/shell/` stanno fuori dal motore perché traducono testo in azioni: sono un secondo modo, accanto al pannello grafico, di comandare lo stesso motore. Non eseguono nulla da sé: propongono l'azione a chi li chiama, cioè a `session`. La CLI è descritta in [cli.md](cli.md).


## Convenzioni del codice

- **Un concetto, un file.** `arp.ts` contiene ARP e nient'altro. Se un file supera le 300 righe circa, probabilmente contiene due concetti. L'11 ottobre 2026 i quattro file che le superavano sono stati divisi, e il 13 ottobre anche `devices/host.ts`, `simulator.ts` (la consegna è passata in `delivery.ts`), `editing.ts` e `session-editing.svelte.ts` (le parti sui router sono passate in `router-editing.ts` e `session-router.svelte.ts`). Il 21 ottobre la sessione è passata da cinque a sette strati (D-105): il file è uscito da `session-core.svelte.ts` in `session-file.svelte.ts`, la cronologia da `session-editing.svelte.ts` in `session-history.svelte.ts`. Il 22 ottobre le annotazioni hanno avuto l'ottavo, `session-annotations.svelte.ts`. Restano poco sopra le 300 righe `shell/windows.ts`, `engine/model/network.ts`, `engine/actions.ts`, `panels/SidePanel.svelte` e `session-demo.svelte.ts`.
- **I nomi seguono la teoria.** Un campo si chiama come sul libro di testo e negli standard: `ttl`, `etherType`, `senderMac`.
- **Identificatori in inglese, commenti e messaggi in italiano.** I nomi dei protocolli e dei loro campi sono in inglese ovunque, e mescolare le due lingue negli identificatori produce nomi goffi. I commenti spiegano il perché in italiano e rimandano al concetto di teoria. È la decisione D-15.
- **Funzioni pure dove possibile.** Una funzione che decide ("dato questo frame e questa tabella MAC, su quali porte lo inoltro?") non modifica nulla e restituisce la risposta. Si legge e si prova da sola. Esempi: `chooseOutputPorts`, `nextHopFor`, `sameNetwork`.
- **I dispositivi non spediscono e non misurano il tempo.** Restituiscono un elenco di cose da fare (frame da inviare, attese da avviare o annullare, esiti) e il simulatore le esegue.
- **Niente scorciatoie intelligenti.** Tra una soluzione breve e una ovvia, si sceglie quella ovvia.
- **Ogni funzione pubblica ha una docstring**: cosa fa, parametri, valore restituito, eccezioni.
- **Ogni comportamento ha un test**, scritto come una piccola storia: costruisco la rete, faccio l'azione, controllo cosa è successo. I nomi dei test sono affermazioni in italiano e si leggono come un elenco di regole. I dispositivi dei test si creano con `createHost` e `createSwitch`, le reti con `tests/engine/builders.ts`.

## Le tre parti dello stato

| Parte | Esempi | Dove sta oggi | Nel file |
| --- | --- | --- | --- |
| Configurazione | dispositivi, porte, collegamenti, indirizzi, rotte statiche | nei dispositivi della rete (`Host`, `Switch`, `Router`) | sì |
| Disegno | coordinate di ogni dispositivo; riquadri e note (annotazioni) | fuori dal motore, in `LoadedFile.positions` e `LoadedFile.annotations` | sì |
| Stato di esecuzione | tabelle MAC e ARP, pacchetti in attesa, echo in sospeso, coda degli eventi, tempo | nei dispositivi e nel `Simulator`, che tiene anche le tabelle di partenza (la tabella di routing no: `routingTableOf` la calcola ogni volta da configurazione e segnale) | le sole tabelle MAC e ARP, se chi salva lo chiede (D-25, D-100); il resto mai |
| Copia di recupero | l'ultima rete con modifiche non salvate, con il nome del file (D-120) | nel browser, in `localStorage`, attraverso `storage/recovery.ts` | è il contenuto di un file, senza tabelle |
| Stato della vista | selezione, tabelle appuntate, terminali aperti e modalità della CLI, filtro, inquadratura, cronologia per annullare; tema, etichette, pannelli aperti, presentazione | in `session` e in `preferences` (`src/ui/`) | no |

`createHost` e `createSwitch` costruiscono un dispositivo "appena acceso": la configurazione data più lo stato di esecuzione iniziale. Li usano il lettore dei file e i test, così lo stato iniziale è definito in un solo punto. Le tabelle di un file salvato con le tabelle non passano da lì: il lettore le restituisce a parte, e il simulatore le aggiunge come tabelle di partenza (`model/tables.ts`).

Annulla e ripristina (requisito ED-5) agiscono solo sulla configurazione e sulle posizioni. Prima di ogni modifica `session` fotografa la configurazione (`takeSnapshot`, in `src/engine/snapshot.ts`) e la mette su una pila insieme alle posizioni: è un oggetto piccolo, e una copia per ogni modifica è più semplice da capire di un meccanismo che inverte le singole operazioni. Annullare invia al motore l'azione `restore-configuration`, che calcola le modifiche tra la rete di adesso e la fotografia e le esegue una alla volta: la simulazione in corso viene trattata come per qualsiasi altra modifica (D-54).

## Cosa non è coperto da test

I test riguardano il motore, la lettura dei file e le parti dell'interfaccia che non hanno bisogno di uno schermo: `view.ts`, che prepara il disegno, `simulation/playback.ts`, l'orologio, e `session`, con modifiche, cronologia, terminali e CLI. I singoli componenti a schermo non hanno test propri. La pagina intera è provata da pochi percorsi eseguiti in un browser vero (decisione D-67), in `tests/e2e/`, con Playwright, sul sito costruito e non sul server di sviluppo:

| File | Percorso |
| --- | --- |
| `lezione.spec.ts` | La lezione del criterio di accettazione del rilascio 1, dall'apertura del file al salvataggio |
| `costruire.spec.ts` | Una rete costruita da zero con il mouse; spostare, annullare, eliminare |
| `file.spec.ts` | Salvare e riaprire, modifiche non salvate, file non valido |
| `vista.spec.ts` | Rotella, sfondo e Adatta; modalità presentazione; fascia, pannello e barra che seguono il loro contenuto |
| `barra.spec.ts` | La barra in alto: i menu Progetto e Visualizza con il mouse e con la tastiera, Salva e annulla, il tema, la presentazione, uno schermo da 1024×768 |
| `fascia.spec.ts` | La fascia in basso: il terminale che non riporta in fondo chi legge più in alto, il comando in grassetto, le schede con le frecce, i nomi lunghi, il bordo per l'altezza, il pulsante «Ultimi eventi» che non copre l'ultima riga, i due messaggi del registro vuoto (D-132) |
| `colonna.spec.ts` | La colonna dei dispositivi: le varianti di switch e router con il mouse, con la tastiera (frecce, Inizio, Esc) e con il dito; la riga tra dispositivi e strumenti in tre altezze di finestra (D-129) |
| `recupero.spec.ts` | La copia di recupero: una rete costruita e una aperta da un file si riprendono dopo aver ricaricato la pagina, con annotazioni e nome del file; salvando, scartando o annullando tutto la copia sparisce; mentre è proposta, una modifica per sbaglio non la cancella (D-121) |
| `strumenti.spec.ts` | Il criterio di accettazione degli strumenti dell'editor, di fila: griglia, PC duplicato quattro volte e collegato, router duplicato, riquadro e nota, spostare, ridimensionare, eliminare e annullare, salvare e riaprire, presentazione, immagine esportata con il tema scuro e una busta in viaggio (con i pixel controllati); l'esportazione spenta sul foglio vuoto (D-119) |
| `esportazione.spec.ts` | L'esportazione nei casi difficili, con una finestra di salvataggio finta: la finestra si apre nel clic, prima di preparare l'immagine; annullare non fa nulla; un errore di scrittura scarta il file a metà; buste ed elenco delle porte che non allargano l'immagine, nota lontana e riquadro grande senza tagli, un disegno lunghissimo entro il limite della tela; il collaudo con router, tabella appuntata, ping, selezione e tema scuro (D-122) |
| `spazi.spec.ts` | Lo spazio del disegno: la fascia in basso che non si apre costruendo la rete e si apre con la scheda Eventi, con un terminale, con E e T in presentazione; il limite dell'ingrandimento automatico per un PC solo e una piccola rete, lo zoom a mano oltre il limite, una rete grande inquadrata tutta, la vista a mano che non cambia posando, il trascinamento senza salti; annotazioni lontane all'apertura, dopo Adatta e in presentazione (D-118) |
| `annotazioni.spec.ts` | Le annotazioni sul disegno: strumenti Riquadro e Nota, disegnare un riquadro in ogni direzione, posare una nota e scriverne il testo su più righe, etichetta e colore, spostare e ridimensionare con un passo da annullare ciascuno e il minimo di 40×40, eliminare, salvare e riaprire (formato 2, e 1 senza annotazioni), dispositivi e cavi dentro un riquadro, Ping e Collega, zoom e Adatta, presentazione in sola lettura, tastiera, cinque grandezze di finestra (D-117) |
| `barretta.spec.ts` | La barretta delle azioni: le azioni di ogni dispositivo e del cavo, Ping, Collega, Terminale, Duplica, accendere e spegnere, tabelle, cavo staccato, eliminare e annullare, la tastiera, la presentazione, il bordo alto e lo zoom; il menu Altro vicino ai bordi sinistro e destro, con la colonna aperta e chiusa, in presentazione al 200% e in un disegno più stretto del menu (D-116) |
| `feedback.spec.ts` | I segnali dell'interfaccia: lo stato della simulazione (ferma, in esecuzione anche senza eventi, Passo, Ricomincia, sospesa), istruzioni di Ping e Collega ed Esc, operazione rifiutata, tempesta, rifiuto e istruzione insieme, filtri e tastiera della scheda Eventi, eventi di prima letti mentre ne arrivano di nuovi, presentazione, cinque grandezze di finestra (D-113) |
| `coerenza.spec.ts` | La coerenza visiva nei due temi: nessun testo dell'interfaccia sotto i 12 px, le misure dei caratteri e i contrasti come li disegna il browser, le icone dei comandi della simulazione con la loro scritta, la spunta dei filtri accesi, il fuoco da tastiera su ogni famiglia di pulsanti, gli stati spenti uguali (D-115) |
| `pannello.spec.ts` | Il pannello laterale: PC e server (identità e IPv4, Invio, uscita dal campo, Esc), valore rifiutato e cambio di dispositivo, router a 4 e 8 interfacce, tabelle ARP e MAC e pulsanti per appuntarle, rotte collegate, statiche e non usate, strati Ethernet, ARP, IPv4 e ICMP, passaggio da dispositivo a cavo e pacchetto, cinque grandezze di finestra e presentazione (D-114) |
| `responsive.spec.ts` | La schermata a 1920×1080, 1366×768, 1280×800, 1024×768 e 900×700: niente scorrimento di lato, comandi interi nella finestra, pannello, colonna, molti terminali, fascia alzata, salvare; la presentazione a ogni ingrandimento; il percorso di uno studente a 1366×768 e 1024×768 (D-112) |
| `router.spec.ts` | Due LAN e un router costruiti con il mouse; le due metà della lezione del criterio di accettazione del rilascio 2: gateway, MAC e TTL attraverso un router, poi routing statico con tre reti e due router |
| `cli.spec.ts` | La lezione del criterio di accettazione della CLI: due router configurati da terminale, `show`, `ping` e `traceroute`, uno switch con una porta spenta, le VLAN da CLI (modalità `config-vlan`, Tab, cronologia dei comandi, `show vlan brief`, ping dentro e fuori dalla VLAN), e un trunk tra due switch configurato da CLI, provato con il ping, salvato in versione 4 e riaperto |
| `trunk.spec.ts` | I trunk dal pannello dello switch: due switch, VLAN, porte access e trunk, nativa e VLAN consentite, ping, eventi e dettagli del frame con il tag, una modifica dalla CLI e Annulla, salvataggio in versione 4 e riapertura; la configurazione conservata su una porta tornata access, da tastiera; uno switch da 24 porte con un trunk aperto in quattro grandezze di finestra e in presentazione (D-156) |
| `vlan.spec.ts` | Le VLAN dal pannello dello switch: lo studente crea VLAN 10 e 20, assegna le porte, prova con il ping, guarda la tabella MAC, salva e riapre; eliminare una VLAN e annullare, da tastiera; uno switch da 24 porte in quattro grandezze di finestra e in presentazione (D-145) |

Le finestre di Chrome per scegliere dove aprire e salvare non si possono comandare da un test: lì l'app viene provata con il ripiego che usa negli altri browser, cioè campo di tipo file e scaricamento. L'aspetto (colori, dimensioni, leggibilità) resta da guardare a occhio.

A ogni push GitHub Actions esegue test, controllo dei tipi e test della pagina (`.github/workflows/controlli.yml`) e segna l'esito sul commit. I test della pagina girano in tre lavori paralleli, uno per browser: Chromium, Firefox e WebKit (D-123). Non blocca nulla da solo, ma il sito delle classi si aggiorna solo portando un commit sul ramo `stabile`, e lo si fa dopo che i controlli su quel commit sono passati (D-99).
