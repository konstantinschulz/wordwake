<!--
  Das Tagesrätsel: one word a day for everyone (see lib/daily.ts). No time:
  the fewer letters needed, the better. The state is saved after every step,
  so leaving and coming back neither loses nor resets anything.

  Like the games, everything needed while typing sits at the top, so the
  on-screen keyboard cannot hide it.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import LetterTiles from '../components/LetterTiles.svelte';
  import {
    dailyNumber,
    dailyStreak,
    dailyWord,
    dayKey,
    giveUp,
    newDaily,
    reveal,
    revealOrder,
    shareText,
    untilNext,
    type DailyState,
  } from '../lib/daily';
  import { checkDailyGuess } from '../lib/puzzles';
  import { sky } from '../lib/sky.svelte';
  import type { Notice } from '../lib/notice';

  interface Props {
    /** All daily puzzles so far, by day. */
    daily: Record<string, DailyState>;
    onChange: (key: string, state: DailyState) => void;
    onClose: () => void;
  }
  let { daily, onChange, onClose }: Props = $props();

  // The day it was opened: past midnight, this one stays until it is closed.
  const key = dayKey();
  const word = dailyWord(key);
  const order = revealOrder(key, word.length);
  const date = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

  const today = $derived(daily[key] ?? newDaily());
  const shown = $derived(new Set(order.slice(0, today.done ? word.length : today.revealed)));
  const streak = $derived(dailyStreak(daily, key));

  let value = $state('');
  let message = $state<Notice | null>(null);
  let shareMessage = $state<Notice | null>(null);
  let checking = false;

  // A guessed word lights up the sky, as a good round does.
  $effect(() => {
    sky.boost = today.solved ? 0.8 : 0;
  });

  function save(next: DailyState) {
    onChange(key, next);
  }

  // Opened for the first time today: keep that, so the start page shows it as begun.
  $effect(() => {
    untrack(() => {
      if (!daily[key]) save(newDaily());
    });
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (today.done || checking || !value.trim()) return;
    const guess = value.trim();
    checking = true;
    const result = await checkDailyGuess(guess, word, order.slice(0, today.revealed), today.guesses);
    checking = false;
    value = '';
    if (result === 'solved') {
      save({ ...today, done: true, solved: true });
      message = null;
      return;
    }
    message = {
      wrong: { text: `„${guess}“ ist es nicht – ein Buchstabe mehr.`, tone: 'info' as const },
      length: { text: `Das Wort hat ${word.length} Buchstaben. Zählt nicht als Versuch.`, tone: 'warn' as const },
      letters: { text: 'Passt nicht zu den Buchstaben, die schon zu sehen sind. Zählt nicht.', tone: 'warn' as const },
      unknown: { text: `„${guess}“ kenne ich nicht. Zählt nicht als Versuch.`, tone: 'warn' as const },
      again: { text: `„${guess}“ hattest du schon.`, tone: 'warn' as const },
    }[result];
    if (result === 'wrong') save(reveal({ ...today, guesses: [...today.guesses, guess] }, word.length));
  }

  function showLetter() {
    message = null;
    save(reveal(today, word.length));
  }

  async function share() {
    const text = shareText(key, today, location.origin + location.pathname);
    try {
      if (navigator.share) {
        await navigator.share({ text });
        shareMessage = null;
      } else {
        await navigator.clipboard.writeText(text);
        shareMessage = { text: 'Ergebnis kopiert – füg es in eine Nachricht ein.', tone: 'good' };
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') shareMessage = { text: 'Teilen hat nicht geklappt.', tone: 'warn' };
    }
  }
</script>

<main>
  <div class="top">
    <button class="close" aria-label="Schließen" onclick={onClose}>✕</button>
    <div>
      <h1>Tagesrätsel <span class="number">Nr. {dailyNumber(key)}</span></h1>
      <p class="muted small">{date} · ein Wort für alle</p>
    </div>
  </div>

  <div data-testid="daily-tiles"><LetterTiles {word} {shown} /></div>

  {#if !today.done}
    <p class="muted rules">
      Welches Wort ist es? Du kannst Buchstaben aufdecken, und jeder falsche Versuch deckt einen auf. Je weniger du
      brauchst, desto besser.
    </p>
    <form class="entry" onsubmit={submit}>
      <input
        bind:value
        type="text"
        enterkeyhint="send"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder="Dein Tipp"
        aria-label="Wort eingeben"
      />
      <button class="send" type="submit" aria-label="Wort prüfen">✓</button>
    </form>
    <p class="notice-line" role="status">
      {#if message}<span class="notice {message.tone}">{message.text}</span>{/if}
    </p>
    <div class="actions">
      <button class="btn ghost" onclick={showLetter}>Buchstabe aufdecken</button>
      <button class="link" onclick={() => save(giveUp(today))}>Auflösen</button>
    </div>
  {:else}
    <section class="result card pop" data-testid="daily-result">
      {#if today.solved}
        <p class="headline">Erraten! 🌅</p>
        <p>
          Mit <strong>{today.revealed}</strong> von {word.length} Buchstaben{today.revealed === 1 ? ' – nur dem ersten!' : '.'}
        </p>
      {:else}
        <p class="headline">Diesmal nicht 😴</p>
        <p>Gesucht war <strong>{word}</strong>. Morgen gibt es ein neues.</p>
      {/if}
      {#if streak > 1}<p class="streak">🔥 {streak} Tage in Folge erraten</p>{/if}
      <button class="btn" onclick={share}>Ergebnis teilen</button>
      {#if shareMessage}<p class="notice {shareMessage.tone}" role="status">{shareMessage.text}</p>{/if}
      <p class="muted small">Das nächste Rätsel kommt in {untilNext(new Date())}</p>
    </section>
  {/if}

  {#if today.guesses.length > 0}
    <section>
      <h2 class="eyebrow">Versucht</h2>
      <ul class="chips">
        {#each today.guesses as guess (guess)}
          <li class="chip missed">{guess}</li>
        {/each}
      </ul>
    </section>
  {/if}
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding-bottom: 24px;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
  }

  .top > div {
    min-width: 0;
  }

  .close {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--faint);
    color: var(--mist);
    font-size: 0.95rem;
  }

  h1 {
    font-size: 1.5rem;
  }

  .number {
    color: var(--sun-text);
  }

  p {
    margin: 0;
    line-height: 1.4;
  }

  .small {
    font-size: 0.88rem;
  }

  .rules {
    font-size: 0.93rem;
  }

  .entry {
    display: flex;
    gap: 8px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 52px;
    padding: 0 16px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--field);
    color: var(--field-text);
    font: inherit;
    font-size: 1.25rem; /* ≥16px, so iOS does not zoom in */
    outline: none;
  }

  input:focus {
    box-shadow: 0 0 0 3px rgba(246, 178, 94, 0.55);
  }

  input::placeholder {
    color: var(--field-placeholder);
  }

  .send {
    width: 52px;
    border-radius: var(--radius);
    background: var(--sun);
    color: var(--on-accent);
    font-size: 1.4rem;
    font-weight: 700;
  }

  /* One line, so a message never moves the buttons. */
  .notice-line {
    min-height: 1.4em;
    font-size: 0.92rem;
  }

  .notice-line .notice {
    margin: 0;
  }

  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
  }

  .result {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 20px 18px;
    text-align: center;
  }

  .headline {
    font-family: var(--serif);
    font-weight: 700;
    font-size: 1.8rem;
  }

  .result strong {
    color: var(--sun-text);
  }

  .streak {
    font-weight: 600;
  }

  .result .btn {
    margin-top: 6px;
    width: 100%;
  }

  .result .notice {
    margin: 0;
  }

  section h2 {
    margin-bottom: 8px;
  }
</style>
