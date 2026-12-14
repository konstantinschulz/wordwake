<!--
  Progress beyond the single round: the wake levels and all badges, earned
  ones bright, open ones dimmed with what it takes.
-->
<script lang="ts">
  import { BADGES, wakefulness, WAKE_LEVELS } from '../lib/progress';
  import type { SavedState } from '../lib/storage';

  interface Props {
    saved: SavedState;
    onBack: () => void;
  }
  let { saved, onBack }: Props = $props();

  const wake = $derived(wakefulness(saved.rounds));
  const earned = $derived(new Set(BADGES.filter((b) => b.earned(saved)).map((b) => b.id)));
  // The collected ones first, the open ones after, in their usual order.
  const sorted = $derived([...BADGES].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id))));
</script>

<main>
  <div class="top">
    <button class="link" onclick={onBack}>‹ Zurück</button>
  </div>

  <section>
    <h2>Wie wach bist du?</h2>
    <p class="muted">
      Jedes Wort, das du in irgendeinem Spiel findest, weckt deinen Wortschatz ein Stück weiter auf. Es zählt jedes
      Wort einmal: Bisher {wake.words === 1 ? 'ist es 1 Wort' : `sind es ${wake.words} verschiedene Wörter`}.
    </p>
    <ol class="levels">
      {#each WAKE_LEVELS as level (level.from)}
        <li class:reached={wake.words >= level.from} class:current={level === wake.level}>
          <span class="emoji" aria-hidden="true">{level.emoji}</span>
          <span class="name">{level.title}</span>
          <span class="muted">{level.from === 0 ? 'Start' : `ab ${level.from}`}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section>
    <h2>Abzeichen</h2>
    <p class="muted">{earned.size} von {BADGES.length} gesammelt.</p>
    <ul class="badges" data-testid="badges">
      {#each sorted as badge (badge.id)}
        <li class="card" class:earned={earned.has(badge.id)} aria-label="{badge.title}{earned.has(badge.id) ? '' : ' (noch offen)'}">
          <span class="emoji" aria-hidden="true">{badge.emoji}</span>
          <strong>{badge.title}</strong>
          <span class="muted">{badge.text}</span>
        </li>
      {/each}
    </ul>
  </section>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: 26px;
    padding-bottom: 24px;
  }

  h2 {
    font-size: 1.3rem;
    margin-bottom: 8px;
  }

  p {
    line-height: 1.45;
    margin: 0 0 12px;
  }

  .levels {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .levels li {
    display: grid;
    grid-template-columns: 2.2rem 1fr auto;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border-radius: 10px;
    opacity: 0.45;
  }

  .levels li.reached {
    opacity: 1;
  }

  .levels li.current {
    background: var(--faint);
    border: 1px solid var(--sun);
  }

  .levels .emoji {
    font-size: 1.5rem;
  }

  .badges {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 8px;
  }

  .badges li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 10px 6px;
    text-align: center;
    font-size: 0.8rem;
    line-height: 1.25;
    border-radius: var(--radius-small);
    hyphens: auto;
    overflow-wrap: anywhere;
  }

  .badges strong {
    font-size: 0.85rem;
  }

  /* Open ones step back: quieter frame and text. */
  .badges li:not(.earned) {
    background: none;
    border-style: dashed;
  }

  .badges li:not(.earned) strong {
    color: var(--mist);
  }

  .badges .emoji {
    font-size: 1.8rem;
    line-height: 1.2;
    /* Open badges: in grey, so there is something to look forward to. */
    filter: grayscale(1);
    opacity: 0.4;
  }

  .badges li.earned {
    border-color: var(--sun-text);
  }

  .badges li.earned .emoji {
    filter: none;
    opacity: 1;
  }
</style>
