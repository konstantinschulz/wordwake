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
  import { DURATIONS } from '../lib/storage';
  import { sky, skyBoost } from '../lib/sky.svelte';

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
  $effect(() => {
    if (clock.phase !== 'running') return;
    if (waiting) clock.pause();
    else if (clock.paused) void whenPainted(() => !waiting && clock.resume());
  });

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
    <button class="close" aria-label="Runde abbrechen" onclick={onCancel}>✕</button>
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
        <fieldset class="duration">
          <legend class="eyebrow">Zeit pro Runde</legend>
          <div class="segments">
            {#each DURATIONS as d (d)}
              <button class:active={d === seconds} aria-pressed={d === seconds} onclick={() => onSeconds(d)}>{d} s</button>
            {/each}
          </div>
        </fieldset>
      {/if}
      <button class="btn" onclick={startFromButton}>Los geht’s</button>
      {@render readyActions?.()}
    </div>
  {:else}
    <div class="body">
      {#if pending}<p class="muted" data-testid="loading">Einen Moment, das erste Wort kommt gleich …</p>
      {:else if clock.paused}<p class="muted" data-testid="loading">Die Zeit steht, bis das neue Wort da ist …</p>{/if}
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

<style>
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
    color: var(--sun);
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
    color: var(--paper);
  }

  .urgent .time strong {
    color: var(--dawn);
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

  /* One fixed-height line, so new feedback never moves the input. */
  .feedback {
    flex: none;
    height: 1.5em;
    font-size: 0.95rem;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .feedback span {
    animation: fade 0.25s ease-out;
  }

  .feedback .good {
    color: var(--ok);
  }

  .feedback .warn {
    color: var(--dawn);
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
    background: rgba(251, 244, 234, 0.95);
    color: var(--night);
    font: inherit;
    font-size: 1.25rem; /* ≥16px, so iOS does not zoom in */
    outline: none;
  }

  input:focus {
    box-shadow: 0 0 0 3px rgba(246, 178, 94, 0.55);
  }

  input::placeholder {
    color: #8a8aa3;
  }

  .send {
    width: 52px;
    border-radius: var(--radius);
    background: var(--sun);
    color: var(--night);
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
    border: 0;
    margin: 0 0 8px;
    padding: 0;
  }

  .duration legend {
    margin-bottom: 8px;
    padding: 0;
  }

  .segments {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    padding: 4px;
    gap: 4px;
    border-radius: 999px;
    background: var(--faint);
    border: 1px solid var(--line);
  }

  .segments button {
    min-height: 40px;
    border-radius: 999px;
    font-weight: 600;
    color: var(--mist);
    font-variant-numeric: lining-nums tabular-nums;
    transition: background var(--quick) ease, color var(--quick) ease;
  }

  .segments button.active {
    background: var(--paper);
    color: var(--night);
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
