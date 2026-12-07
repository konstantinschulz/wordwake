<script lang="ts">
  import { suggestions, normalize, type Entry, type Tier } from '../lib/dictionary';
  import { MODES, MANUAL_POINTS, TIER_LABEL } from '../lib/modes';
  import { score, type Round } from '../lib/storage';

  interface Props {
    round: Round;
    previousBest: number;
    /** The round changed because `word` was confirmed (`add`) or retracted. */
    onChange: (round: Round, word: string, add: boolean) => void;
    onAgain: () => void;
    onHome: () => void;
  }
  let { round, previousBest, onChange, onAgain, onHome }: Props = $props();

  const mode = $derived(MODES[round.mode]);
  const total = $derived(score(round));
  const record = $derived(total > previousBest && previousBest > 0);
  const byTier = $derived(
    ([1, 2, 3, 4] as Tier[])
      .map((tier) => ({ tier, count: round.words.filter((w) => w.tier === tier).length }))
      .filter((t) => t.count > 0),
  );

  let missed: Entry[] = $state([]);
  $effect(() => {
    const exclude = new Set(round.words.map((w) => normalize(w.word)));
    suggestions(round.prompt, exclude)
      .then((list) => (missed = list))
      .catch(() => (missed = []));
  });

  function accept(text: string) {
    onChange(
      {
        ...round,
        words: [...round.words, { word: text, points: MANUAL_POINTS, source: 'manual' }],
        rejected: round.rejected.filter((r) => r !== text),
      },
      text,
      true,
    );
  }

  function retract(index: number) {
    const word = round.words[index];
    onChange(
      {
        ...round,
        words: round.words.filter((_, i) => i !== index),
        rejected: [...round.rejected, word.word],
      },
      word.word,
      false,
    );
  }
</script>

<main>
  <header>
    <span class="eyebrow">{mode.title} · {mode.display(round.prompt)} · {round.seconds} s</span>
    <div class="total">
      <strong>{total}</strong>
      <span>{total === 1 ? 'Punkt' : 'Punkte'}</span>
    </div>
    {#if record}
      <p class="record">Neuer Rekord! Bisher: {previousBest}</p>
    {:else if previousBest > 0}
      <p class="muted">Dein Rekord: {previousBest}</p>
    {/if}
    <p class="muted breakdown">
      <span>{round.words.length} {round.words.length === 1 ? 'Wort' : 'Wörter'}</span>
      {#each byTier as t (t.tier)}
        <span class="tier-{t.tier}">{t.count} {TIER_LABEL[t.tier]}</span>
      {/each}
    </p>
  </header>

  {#if round.words.length > 0}
    <section>
      <h2>Deine Wörter</h2>
      <ul class="chips">
        {#each round.words as w, i (w.word)}
          <li class="chip tier-{w.tier ?? 2}" class:manual={w.source === 'manual'}>
            {w.word}<small>+{w.points}</small>
            {#if w.source === 'manual'}
              <button class="undo" aria-label="{w.word} nicht mehr zählen" onclick={() => retract(i)}>✕</button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if round.rejected.length > 0}
    <section>
      <h2>Nicht im Wörterbuch</h2>
      <p class="muted small">Ist doch ein Wort? Tippe es an, dann zählt es {MANUAL_POINTS} Punkt – auch in allen künftigen Runden.</p>
      <ul class="chips">
        {#each round.rejected as text (text)}
          <li>
            <button class="chip unknown" onclick={() => accept(text)}>{text}<small>+ zählen</small></button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if missed.length > 0}
    <section>
      <h2>Wieder wach?</h2>
      <p class="muted small">Diese Wörter hättest du auch finden können:</p>
      <ul class="chips">
        {#each missed as m (m.word)}
          <li class="chip tier-{m.tier}">{m.word}</li>
        {/each}
      </ul>
    </section>
  {/if}

  <div class="actions">
    <button class="btn" onclick={onAgain}>Nochmal</button>
    <button class="btn ghost" onclick={onHome}>Start</button>
  </div>
</main>

<style>
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 26px;
  }

  header {
    text-align: center;
    padding-top: 24px;
  }

  header p {
    margin: 6px 0 0;
  }

  .total {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 10px;
  }

  .total strong {
    font-family: var(--serif);
    font-size: 5rem;
    line-height: 1;
    color: var(--sun);
  }

  .breakdown span + span::before {
    content: ' · ';
    color: var(--mist);
  }

  .record {
    color: var(--sun);
    font-weight: 700;
  }

  .tier-1 { color: var(--tier-1); }
  .tier-2 { color: var(--tier-2); }
  .tier-3 { color: var(--tier-3); }
  .tier-4 { color: var(--tier-4); }
  .chip { color: var(--paper); }

  h2 {
    font-size: 1.25rem;
    margin-bottom: 10px;
  }

  .small {
    font-size: 0.9rem;
    margin: -4px 0 10px;
  }

  .chip.unknown {
    border-style: dashed;
    color: var(--mist);
  }

  .chip.unknown small {
    color: var(--sun);
  }

  .chip.manual small {
    color: var(--ok);
  }

  .undo {
    font-size: 0.7rem;
    color: var(--mist);
    padding: 0 0 0 2px;
  }

  .actions {
    margin-top: auto;
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 10px;
    position: sticky;
    bottom: max(env(safe-area-inset-bottom), 12px);
  }
</style>
