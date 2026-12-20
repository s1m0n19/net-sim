<script lang="ts">
  // Il nome del file in Salva con nome, dove il browser sa solo scaricare
  // (Firefox, Safari): un dialogo modale dell'app al posto della
  // finestrella del browser, con lo stesso aspetto e lo stesso tema del
  // resto (D-176). Il resto della pagina è inerte finché non si risponde.
  //
  // Il campo ha il fuoco all'apertura, con il nome già scritto e
  // selezionato: si sostituisce scrivendo. Invio salva, Esc vale Annulla.
  // Con il campo vuoto Salva non si può premere.
  import { onMount } from "svelte";
  import { FILE_EXTENSION } from "../session.svelte";

  let {
    name,
    onanswer,
    fallbackFocus,
  }: {
    // Il nome proposto, senza l'estensione.
    name: string;
    // La risposta: il nome scelto, senza l'estensione, oppure null se si
    // annulla. Arriva una volta sola.
    onanswer: (name: string | null) => void;
    // Dove riportare il fuoco se il comando che ha aperto il dialogo non
    // c'è più (una voce del menu, che si è chiuso).
    fallbackFocus: () => HTMLElement | null;
  } = $props();

  let dialog: HTMLDialogElement;
  let field: HTMLInputElement;
  // Il nome scritto: parte da quello proposto.
  // svelte-ignore state_referenced_locally
  let typed = $state(name);
  const chosen = $derived(withoutExtension(typed));
  // Il comando che aveva il fuoco quando è stato chiesto il nome.
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let answered = false;

  onMount(() => {
    dialog.showModal();
    field.focus();
    field.select();
  });

  // Chi scrive anche l'estensione non la ritrova doppia.
  function withoutExtension(text: string): string {
    return text.trim().replace(/(\.netsim)?\.json$/i, "").trim();
  }

  function answer(result: string | null) {
    // Un doppio clic o un Invio ripetuto non rispondono due volte.
    if (answered) return;
    answered = true;
    dialog.close();
    const target = opener?.isConnected ? opener : fallbackFocus();
    target?.focus();
    onanswer(result);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (chosen !== "") answer(chosen);
  }

  // I tasti premuti nel dialogo non arrivano alle scorciatoie della pagina
  // (Canc, Ctrl+Z, i tasti della presentazione); Ctrl+S non apre il
  // salvataggio della pagina del browser.
  function onKey(event: KeyboardEvent) {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") event.preventDefault();
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="file-name-title"
  aria-describedby="file-name-text"
  oncancel={(event) => {
    // Esc vale Annulla; il dialogo lo chiude answer.
    event.preventDefault();
    answer(null);
  }}
  onkeydown={onKey}
>
  <form onsubmit={submit}>
    <h2 id="file-name-title">Salva con nome</h2>
    <label for="file-name">Nome del file</label>
    <div class="name">
      <input id="file-name" bind:this={field} bind:value={typed} autocomplete="off" spellcheck="false" />
      <span class="extension mono" aria-hidden="true">{FILE_EXTENSION}</span>
    </div>
    <p id="file-name-text">Il file va nella cartella dei download del browser.</p>
    <div class="buttons">
      <button type="button" class="btn" onclick={() => answer(null)}>Annulla</button>
      <button type="submit" class="btn primary" disabled={chosen === ""}>Salva</button>
    </div>
  </form>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    width: min(460px, calc(100vw - 32px));
    padding: 20px 22px 18px;
    border: 1px solid var(--line);
    border-radius: var(--radius-float);
    background: var(--surface);
    color: var(--ink);
    box-shadow: var(--shadow-menu);
  }
  dialog::backdrop {
    background: rgba(15, 23, 35, 0.35);
  }
  h2 {
    margin: 0 0 12px;
    font-size: 1.05rem;
    font-weight: 600;
  }
  label {
    display: block;
    margin-bottom: 4px;
    color: var(--muted);
  }
  /* Il campo e, accanto, l'estensione che verrà aggiunta. */
  .name {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  input {
    flex: 1;
    min-width: 0;
    box-sizing: border-box;
    padding: 5px 8px;
    font: inherit;
    font-family: var(--font-mono);
    color: var(--ink);
    background: var(--canvas);
    border: 1px solid var(--field-border);
    border-radius: var(--radius);
  }
  input:hover:not(:focus) {
    border-color: var(--muted);
  }
  input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .extension {
    flex: none;
    color: var(--muted);
  }
  p {
    margin: 8px 0 18px;
    color: var(--muted);
    font-size: var(--text-small);
    line-height: 1.45;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }
  .buttons .btn {
    padding: 6px 14px;
  }
</style>
