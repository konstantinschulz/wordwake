<!--
  What the player can do with a word the app showed or accepted: block it for
  themselves, or report it to the developer. Opens as a modal sheet.
-->
<script lang="ts">
  import { REPORT_REASONS, type ReportReason } from '../lib/storage';
  import { backCloses } from '../lib/screen-history';

  interface Props {
    word: string;
    /** Where the word came up, shown and sent with a report. */
    context: string;
    /** Rare words: one or two short meanings (from Wiktionary). */
    meaning?: string[];
    blocked: boolean;
    /** Whether "Falsches Kettenglied" makes sense (Wortkette). */
    chain: boolean;
    onBlock: (block: boolean) => void;
    onReport: (reason: ReportReason, note: string) => void;
    onClose: () => void;
  }
  let { word, context, meaning, blocked, chain, onBlock, onReport, onClose }: Props = $props();

  let dialog: HTMLDialogElement;
  let reporting = $state(false);
  let reason: ReportReason | null = $state(null);
  let note = $state('');

  const reasons = $derived(
    (Object.keys(REPORT_REASONS) as ReportReason[]).filter((r) => chain || r !== 'wrong-link'),
  );

  // The back button closes the sheet, not the result behind it.
  let release = () => {};
  $effect(() => {
    dialog.showModal();
    release = backCloses(() => dialog.close());
    // Taken away without closing (a blocked word leaves the result): its back step goes too.
    return () => release();
  });

  function closed() {
    release();
    onClose();
  }
</script>

<dialog bind:this={dialog} class="sheet" onclose={closed} aria-label="„{word}“">
  <h2>{word}</h2>
  {#if meaning?.length}
    <p class="meaning" data-testid="sheet-meaning">{meaning.join(' · ')}</p>
  {/if}
  <p class="muted context">{context}</p>

  {#if !reporting}
    <div class="actions">
      {#if blocked}
        <button class="btn ghost" onclick={() => onBlock(false)}>Wieder zählen lassen</button>
      {:else}
        <button class="btn ghost" onclick={() => onBlock(true)}>Soll ab jetzt nicht mehr gelten</button>
        <p class="muted hint">Das Wort zählt dann nicht mehr und wird dir nicht mehr vorgeschlagen.</p>
      {/if}
      <button class="btn ghost" onclick={() => (reporting = true)}>Melden …</button>
      <p class="muted hint">Sollte das Wort für alle anders behandelt werden? Dann sag Bescheid.</p>
      <button class="link" onclick={() => dialog.close()}>Abbrechen</button>
    </div>
  {:else}
    <fieldset>
      <legend class="eyebrow">Was stimmt nicht?</legend>
      <div class="reasons">
        {#each reasons as r (r)}
          <button class="chip" class:active={reason === r} aria-pressed={reason === r} onclick={() => (reason = r)}>
            {REPORT_REASONS[r]}
          </button>
        {/each}
      </div>
    </fieldset>
    <label class="note">
      <span class="eyebrow">Anmerkung (freiwillig)</span>
      <textarea bind:value={note} rows="2" placeholder="z. B. ein Nachname"></textarea>
    </label>
    <div class="actions">
      <button class="btn" disabled={!reason} onclick={() => reason && onReport(reason, note.trim())}>Vormerken</button>
      <button class="link" onclick={() => (reporting = false)}>Zurück</button>
    </div>
  {/if}
</dialog>

<style>
  .meaning {
    margin: 0 0 6px;
    line-height: 1.4;
  }

  .sheet {
    width: min(520px, calc(100vw - 24px));
    margin: auto auto max(env(safe-area-inset-bottom), 12px);
    padding: 20px 20px 16px;
    border: 1px solid var(--line);
    border-radius: 20px;
    background: var(--sheet);
    color: var(--text);
  }

  .sheet::backdrop {
    background: var(--shade);
  }

  h2 {
    font-size: 1.6rem;
  }

  .context {
    margin: 4px 0 16px;
    font-size: 0.9rem;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .hint {
    margin: 0 0 10px;
    font-size: 0.85rem;
    text-align: center;
  }

  fieldset {
    border: 0;
    margin: 0 0 14px;
    padding: 0;
  }

  legend {
    padding: 0;
    margin-bottom: 8px;
  }

  .reasons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .reasons .active {
    background: var(--selected);
    color: var(--on-selected);
  }

  .note {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 14px;
  }

  textarea {
    font: inherit;
    font-size: 1rem; /* no zoom on iOS */
    color: var(--text);
    background: var(--faint);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 10px 12px;
    resize: vertical;
  }
</style>
