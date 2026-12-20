<script lang="ts">
  // L'ossatura della schermata: barra in alto, colonna dei dispositivi,
  // disegno, pannello laterale, fascia in basso. Qui si decide solo dove
  // sta ogni area: i componenti non sanno in quale posizione si trovano.
  import { untrack } from "svelte";
  import { followContent, stripFollows, type StripContent } from "./layout/auto-open";
  import Palette from "./layout/Palette.svelte";
  import RecoveryOffer from "./layout/RecoveryOffer.svelte";
  import TopBar from "./layout/TopBar.svelte";
  import { preferences } from "./preferences.svelte";
  import SidePanel from "./panels/SidePanel.svelte";
  import { session } from "./session.svelte";
  import BottomStrip from "./strip/BottomStrip.svelte";
  import Topology from "./topology/Topology.svelte";

  // La fascia in basso si apre da sola solo per il primo terminale, che si
  // apre sempre con un gesto esplicito; gli eventi non la aprono, perché
  // il motore ne scrive anche per ogni modifica della rete (D-118). Si
  // chiude da sola quando non resta nulla (D-107). In presentazione non si
  // apre da sola: lì la aprono T ed E.
  const stripContent = $derived<StripContent>({
    terminals: session.terminals.length,
    events: session.view.events.length,
  });
  let stripBefore: StripContent = { terminals: 0, events: 0 };
  $effect(() => {
    const now = stripContent;
    untrack(() => {
      const next = stripFollows(preferences.stripOpen, stripBefore, now);
      stripBefore = now;
      if (next && !preferences.stripOpen && preferences.presenting) return;
      preferences.stripOpen = next;
    });
  });

  // In presentazione il pannello laterale segue la selezione: si apre
  // quando si seleziona qualcosa e si chiude quando la si toglie.
  let selectedBefore = false;
  $effect(() => {
    const has = session.selection !== null;
    const presenting = preferences.presenting;
    untrack(() => {
      if (presenting) {
        const next = followContent(preferences.sideOpen, selectedBefore, has);
        // Chiuso per far posto alla fascia aperta (D-140): non si riapre da solo.
        const yielded = preferences.sideYieldedToStrip && preferences.stripOpen && next && !preferences.sideOpen;
        preferences.sideOpen = yielded ? false : next;
      }
      selectedBefore = has;
    });
  });
</script>

<div class="shell" class:presenting={preferences.presenting} style="--ui-scale: {preferences.scale}">
  <div class="top"><TopBar /></div>
  <!-- Le righe sotto la barra: il file che non si apre, il lavoro da
       ripristinare. Ci sono solo quando servono. -->
  <div class="notices">
    {#if session.error !== null}
      <div class="error" role="alert">
        <span><strong>Il file non si può aprire.</strong> {session.error}</span>
        <button class="btn" onclick={() => (session.error = null)}>Chiudi</button>
      </div>
    {/if}
    <RecoveryOffer />
  </div>
  <!-- In presentazione la colonna dei dispositivi non c'è. -->
  {#if preferences.presenting}
    <span></span>
  {:else}
    <Palette />
  {/if}
  <Topology />
  <SidePanel />
  <div class="bottom"><BottomStrip /></div>
</div>

<style>
  .shell {
    height: 100%;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-rows: var(--bar-height) auto minmax(0, 1fr) auto;
  }
  /* min-width: 0 perché una riga troppo lunga (molte schede, un nome di
     file lungo) non allarghi la pagina: si accorcia o scorre al suo
     interno (D-112). */
  .top,
  .notices,
  .bottom {
    grid-column: 1 / -1;
    min-width: 0;
  }
  .top {
    display: grid;
  }
  .error {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: var(--surface);
    border-bottom: 2px solid var(--down);
  }
  /* La riga dell'errore esiste solo quando c'è un errore: senza, colonna,
     disegno e pannello vanno sulla riga che si allarga. */
  .shell > :global(aside),
  .shell > :global(.canvas) {
    grid-row: 3;
  }
  .bottom {
    grid-row: 4;
  }
  /* In presentazione barre, pannello e fascia si ingrandiscono. Il disegno
     no: lì crescono i singoli elementi, e lo decide Topology. */
  /* In presentazione il pannello laterale, ingrandito, non prende più di
     due quinti della larghezza: il disegno resta la parte più grande anche
     su uno schermo stretto (D-112). */
  .presenting {
    /* Le misure provate in aula, più grandi di quelle dell'editor (D-178),
       che il fattore di ingrandimento moltiplica. */
    --text-base: 13px;
    --text-tech: 13px;
    --text-title: 16px;
    --space-2: 8px;
    --space-3: 12px;
    --bar-height: 52px;
    --bar-control: 34px;
    font-size: var(--text-base);
    grid-template-rows: calc(var(--bar-height) * var(--ui-scale)) auto minmax(0, 1fr) auto;
  }
  .presenting > :global(aside:not(.closed)) {
    width: min(290px, calc(40vw / var(--ui-scale)));
  }
  .presenting > span {
    grid-row: 3;
  }
  .presenting > .top,
  .presenting > .notices,
  .presenting > .bottom,
  .presenting > :global(aside),
  .presenting :global(.canvas > .bar),
  .presenting :global(.canvas > .messages),
  .presenting :global(.canvas > .zoom) {
    zoom: var(--ui-scale);
  }
</style>
