<!--
  The frame every game mode plays in.

  Layout rule: everything needed while typing (prompt or hint, time, score,
  feedback, input) sits in one compact block at the top. The on-screen
  keyboard covers the bottom of the screen, so it can only hide the body
  below (word list etc.). tests/keyboard.spec.ts checks this for every mode
  and several phone sizes.
-->
<script lang="ts">
  import { onDestroy, tick, untrack, type Snippet } from 'svelte';
  import type { Feedback, RoundClock } from '../lib/clock.svelte';
  import Segmented from './Segmented.svelte';
  import { DURATIONS } from '../lib/storage';
  import { sky, skyBoost } from '../lib/sky.svelte';
  import { blockBack } from '../lib/screen-history';

  interface Props {
    clock: RoundClock;
    title: string;
    tagline: string;
    /** Big text in the status row (letter or word beginning). */
    prompt?: string;
    score: number;
    feedback: Feedback | null;
    placeholder?: string;
    onSubmit: (text: string) => void;
    onCancel: () => void;
    /** Called when the round starts (button or first word). */
    onStart?: () => void;
    /**
     * The first task (start word, puzzle) is still loading. A start waits for
     * it: the time only runs once the player can see what to do.
     */
    waiting?: boolean;
    /** Cue row under the time bar, part of the always-visible block. */
    hint?: Snippet;
    /** Extra buttons before the round starts. */
    readyActions?: Snippet;
    /** Extra buttons while the round runs, next to "Runde beenden". */
    playActions?: Snippet;
    /** Body while playing (may end up under the keyboard). */
    children: Snippet;
    /** No time limit (playing with children): time and time bar are hidden. */
    untimed?: boolean;
    /** Bigger text, to read out to children. */
    large?: boolean;
    /** The length of a round, chosen before the start (timed modes). */
    seconds?: number;
    onSeconds?: (seconds: number) => void;
  }
  let {
    clock,
    title,
    tagline,
    prompt = '',
    score,
    feedback,
    placeholder = 'Nächstes Wort',
    onSubmit,
    onCancel,
    onStart,
    waiting = false,
    hint,
    readyActions,
    playActions,
    children,
    untimed = false,
    large = false,
    seconds,
    onSeconds,
  }: Props = $props();

  // The length chosen before the start; afterwards it stays.
  $effect(() => {
    if (!untimed && seconds) clock.setSeconds(seconds);
  });

  // Every point lightens the sky a little (see DESIGN.md).
  $effect(() => {
    sky.boost = skyBoost(score);
  });

  // "+3" rising from the score when points come in.
  let gains = $state<{ id: number; points: number }[]>([]);
  let lastScore = untrack(() => score);
  let gainId = 0;
  $effect(() => {
    const added = score - lastScore;
    lastScore = score;
    if (added <= 0) return;
    const id = ++gainId;
    gains = [...gains, { id, points: added }];
    setTimeout(() => (gains = gains.filter((g) => g.id !== id)), 900);
  });

  let value = $state('');
  let input: HTMLInputElement;
  /** The player started, but the first task is not there yet. */
  let pending = $state(false);

  function start() {
    if (clock.phase !== 'ready') return;
    if (waiting) pending = true;
    else begin();
  }

  function begin() {
    if (clock.phase !== 'ready') return;
    clock.start();
    onStart?.();
  }

  // Once the first task has arrived: start the time after it is on screen,
  // i.e. after Svelte updated the page and the browser painted it.
  $effect(() => {
    if (!pending || waiting) return;
    pending = false;
    void whenPainted(begin);
  });

  // Mid-round, the next task can load too (Neuer Anfang): the time holds
  // until it is on screen, as at the start.
  // The same while the player is asked whether to leave (see below).
  $effect(() => {
    if (clock.phase !== 'running') return;
    if (waiting || asking || leaving) clock.pause();
    else if (clock.paused) void whenPainted(() => !waiting && !asking && !leaving && clock.resume());
  });

  // A back gesture mid-round is easily made by mistake: it asks first, and
  // the time stands meanwhile. Back again (or Escape) means "Weiterspielen";
  // only the button leaves. Before the start and after the end, back just goes back.
  let asking = $state(false);
  /** On the way out: the time must not run again. */
  let leaving = $state(false);
  let askDialog: HTMLDialogElement;
  let unblock: ((stepBack?: boolean) => void) | undefined;

  $effect(() => {
    if (clock.phase !== 'running') return;
    unblock = blockBack(() => {
      if (asking) stay();
      else asking = true;
    });
    return () => {
      unblock?.();
      unblock = undefined;
    };
  });

  $effect(() => {
    if (asking && !askDialog.open) askDialog.showModal();
  });

  /** "Weiterspielen". Not left to the dialog's close event: that comes a moment later, after a quick next gesture. */
  function stay() {
    asking = false;
    askDialog.close();
  }

  /** ✕ or "Runde abbrechen": out of the round, without a question. */
  function cancel() {
    leaving = true;
    clock.pause();
    unblock?.(false); // leaving steps past the guard entry anyway
    unblock = undefined;
    if (askDialog.open) askDialog.close();
    asking = false;
    onCancel();
  }

  /** After Svelte updated the page and the browser painted it. */
  async function whenPainted(then: () => void) {
    await tick();
    requestAnimationFrame(() => requestAnimationFrame(then));
  }

  /** Start button: focus synchronously, so iOS opens the keyboard. */
  function startFromButton() {
    input.focus();
    start();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (clock.phase === 'done') return;
    const text = value.trim().replace(/\s+/g, '');
    start();
    // Typed before the first task arrived: keep the word for when it is there.
    if (waiting || clock.phase === 'ready') return;
    value = '';
    if (!text) return;
    onSubmit(text);
  }

  $effect(() => {
    if (clock.phase === 'done') input?.blur();
  });

  onDestroy(() => clock.dispose());
</script>

<main class:urgent={clock.urgent && !untimed} class:large>
  <div class="status">
    <button class="close" aria-label="Runde abbrechen" onclick={cancel}>✕</button>
    <div class="prompt" class:long={prompt.length > 2} data-testid="prompt">{prompt}</div>
    {#if !untimed}
      <div class="time" data-testid="time" aria-label="{clock.secondsLeft} Sekunden übrig">
        <strong>{clock.secondsLeft}</strong> s
      </div>
    {:else}
      <span></span>
    {/if}
    <div class="score" data-testid="score" aria-live="polite">
      <strong>{score}</strong> Pkt.
      {#each gains as gain (gain.id)}<span class="gain" aria-hidden="true">+{gain.points}</span>{/each}
    </div>
  </div>

  {#if !untimed}
    <div
      class="bar"
      role="progressbar"
      aria-label="Verbleibende Zeit"
      aria-valuemin="0"
      aria-valuemax={clock.total / 1000}
      aria-valuenow={clock.secondsLeft}
    >
      <div style:transform="scaleX({clock.fraction})"></div>
    </div>
  {/if}

  {#if hint && (clock.phase !== 'ready' || pending)}
    <div class="hint" data-testid="hint">{@render hint()}</div>
  {/if}

  <div class="feedback" data-testid="feedback" data-feedback-id={feedback?.id ?? 0} aria-live="polite">
    {#key feedback?.id}
      {#if feedback}<span class={feedback.kind}>{feedback.text}</span>{/if}
    {/key}
  </div>

  <form onsubmit={submit} class="entry">
    <input
      bind:this={input}
      bind:value
      type="text"
      inputmode="text"
      enterkeyhint="next"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder={pending ? 'Einen Moment …' : clock.phase === 'ready' ? 'Tippe los …' : placeholder}
      aria-label="Wort eingeben"
      disabled={clock.phase === 'done'}
    />
    <!-- A check mark, not the enter arrow ↵: that points back, like the way out of a dead end. -->
    <button class="send" type="submit" aria-label="Wort prüfen" disabled={clock.phase === 'done'}>✓</button>
  </form>

  {#if clock.phase === 'ready' && !pending}
    <div class="ready">
      <h1 class="ready-title">{title}</h1>
      <p class="muted">{tagline}.</p>
      {#if !untimed && seconds && onSeconds}
        <div class="duration">
          <Segmented
            label="Zeit pro Runde"
            options={DURATIONS.map((d) => ({ id: d, label: `${d} s` }))}
            value={seconds}
            onChange={onSeconds}
          />
        </div>
      {/if}
      <button class="btn" onclick={startFromButton}>Los geht’s</button>
      {@render readyActions?.()}
    </div>
  {:else}
    <div class="body">
      {#if pending}<p class="muted" data-testid="loading">Einen Moment, das erste Wort kommt gleich …</p>
      {:else if clock.paused && !asking}<p class="muted" data-testid="loading">Die Zeit steht, bis das neue Wort da ist …</p>{/if}
      {@render children()}
      {#if clock.phase === 'running'}
        <div class="actions">
          {@render playActions?.()}
          <button class="link" onclick={() => clock.finish()}>Runde beenden</button>
        </div>
      {/if}
    </div>
  {/if}
</main>

<dialog bind:this={askDialog} class="ask" aria-labelledby="ask-title" onclose={() => (asking = false)} data-testid="ask-leave">
  <h2 id="ask-title">Runde abbrechen?</h2>
  <p class="muted">
    Die Zeit steht, solange du überlegst. Eine abgebrochene Runde zählt nicht{score > 0
      ? ` – auch nicht deine ${score} ${score === 1 ? 'Punkt' : 'Punkte'}`
      : ''}.
  </p>
  <div class="ask-actions">
    <button class="btn" onclick={stay}>Weiterspielen</button>
    <button class="btn ghost" onclick={cancel}>Runde abbrechen</button>
  </div>
</dialog>

<style>
  .ask {
    width: min(420px, calc(100vw - 24px));
    margin: auto;
    padding: 20px 20px 16px;
    border: 1px solid var(--line);
    border-radius: 20px;
    background: var(--sheet);
    color: var(--text);
  }

  .ask::backdrop {
    background: var(--shade);
  }

  .ask h2 {
    font-size: 1.4rem;
  }

  .ask p {
    margin: 8px 0 16px;
    line-height: 1.4;
  }

  .ask-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /*
   * Fixed to the visible part of the screen: --vv-top and --vv-height follow
   * window.visualViewport (see main.ts). On iOS the keyboard does not shrink
   * the page, so 100dvh alone would reach under the keyboard.
   */
  main {
    position: fixed;
    top: var(--vv-top, 0px);
    left: 0;
    right: 0;
    height: var(--vv-height, 100dvh);
    max-width: 560px;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), 10px) max(env(safe-area-inset-right), 16px) 0
      max(env(safe-area-inset-left), 16px);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .status {
    display: grid;
    grid-template-columns: 40px 1fr auto auto;
    align-items: center;
    gap: 12px;
    min-height: 52px;
  }

  .close {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--faint);
    color: var(--mist);
    font-size: 0.95rem;
  }

  .prompt {
    font-family: var(--serif);
    font-weight: 700;
    font-size: 2.6rem;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .prompt.long {
    font-size: 1.9rem;
  }

  .time,
  .score {
    color: var(--mist);
    font-variant-numeric: lining-nums tabular-nums;
    white-space: nowrap;
  }

  .score {
    position: relative;
  }

  /* Points just scored, rising and fading above the score. */
  .gain {
    position: absolute;
    right: 0;
    top: 60%;
    font-family: var(--serif);
    font-weight: 700;
    font-size: 1.1rem;
    color: var(--sun-text);
    pointer-events: none;
    animation: rise 0.9s var(--ease-out) forwards;
  }

  @keyframes rise {
    from {
      opacity: 1;
      transform: translateY(0);
    }
    to {
      opacity: 0;
      transform: translateY(-30px);
    }
  }

  .time strong,
  .score strong {
    font-family: var(--serif);
    font-size: 1.6rem;
    color: var(--text);
  }

  .urgent .time strong {
    color: var(--dawn-text);
    animation: pulse 1s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.4;
    }
  }

  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
    flex: none;
  }

  .bar div {
    height: 100%;
    background: var(--sun);
    transform-origin: left;
    transition: transform 0.1s linear, background 0.3s ease;
  }

  .urgent .bar div {
    background: var(--dawn);
  }

  .hint {
    flex: none;
  }

  /* Read out to children: the link and the chain in big letters. */
  .large :global(.next strong) {
    font-size: 3rem;
  }

  .large .body {
    font-size: 1.25rem;
  }

  /*
   * Room for two lines, so most feedback never moves the input. Explanations
   * of a rejected word are important: they wrap instead of being cut off,
   * and the rare longer one may take a third line.
   */
  .feedback {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: calc(2 * 1.3em);
    font-size: 0.95rem;
    line-height: 1.3;
    text-align: center;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .feedback span {
    animation: fade 0.25s ease-out;
  }

  .feedback .good {
    color: var(--ok);
  }

  .feedback .warn {
    color: var(--dawn-text);
  }

  .feedback .info {
    color: var(--mist);
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  .entry {
    display: flex;
    gap: 8px;
    flex: none;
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

  .ready {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 10px;
    overflow-y: auto;
  }

  .ready p {
    margin: 0;
    line-height: 1.4;
  }

  .ready-title {
    font-size: 1.6rem;
  }

  .ready .muted {
    margin-bottom: 8px;
  }

  .duration {
    margin-bottom: 8px;
  }

  /* The only part that may end up under the keyboard; it scrolls on its own. */
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 4px 0 max(env(safe-area-inset-bottom), 16px);
  }

  .actions {
    display: flex;
    justify-content: center;
    gap: 18px;
  }
</style>
