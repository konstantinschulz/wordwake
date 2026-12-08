<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { lookup, normalize } from '../lib/dictionary';
  import { MANUAL_POINTS, MODES, scoreLookup, TIER_LABEL, type FoundWord, type ModeId } from '../lib/modes';
  import type { Round } from '../lib/storage';

  interface Props {
    mode: ModeId;
    seconds: number;
    /** Words the player confirmed in earlier rounds (normalized form -> spelling). */
    ownWords: Record<string, string>;
    onFinish: (round: Round) => void;
    onCancel: () => void;
  }
  let { mode: modeId, seconds, ownWords, onFinish, onCancel }: Props = $props();

  const mode = $derived(MODES[modeId]);

  type Entry =
    | { key: string; state: 'checking'; text: string }
    | { key: string; state: 'found'; found: FoundWord }
    | { key: string; state: 'unknown'; text: string };

  type Feedback = { kind: 'good' | 'warn' | 'info'; text: string } | null;

  // The parent remounts this component for every round, so props are fixed.
  let prompt = $state(untrack(() => MODES[modeId].newPrompt()));
  let phase = $state<'ready' | 'running' | 'done'>('ready');
  let remaining = $state(untrack(() => seconds * 1000));
  let entries: Entry[] = $state([]);
  let value = $state('');
  let feedback: Feedback = $state(null);
  let feedbackId = $state(0);
  let input: HTMLInputElement;

  let endAt = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const pending = new Set<Promise<void>>();

  const score = $derived(
    entries.reduce((sum, e) => sum + (e.state === 'found' ? e.found.points : 0), 0),
  );
  const fraction = $derived(Math.max(0, remaining / (seconds * 1000)));
  const secondsLeft = $derived(Math.ceil(remaining / 1000));
  const urgent = $derived(phase === 'running' && remaining <= 10_000);

  function start() {
    if (phase !== 'ready') return;
    phase = 'running';
    endAt = performance.now() + seconds * 1000;
    timer = setInterval(tick, 100);
  }

  /** Start button: focus synchronously, so iOS opens the keyboard. */
  function startFromButton() {
    input.focus();
    start();
  }

  function tick() {
    remaining = Math.max(0, endAt - performance.now());
    if (remaining === 0) void end();
  }

  async function end() {
    if (phase === 'done') return;
    phase = 'done';
    clearInterval(timer);
    input?.blur();
    await Promise.all(pending);
    const words: FoundWord[] = [];
    const rejected: string[] = [];
    for (const e of entries) {
      if (e.state === 'found') words.push(e.found);
      else if (e.state === 'unknown') rejected.push(e.text);
    }
    onFinish({
      id: crypto.randomUUID?.() ?? String(Date.now()),
      date: new Date().toISOString(),
      mode: modeId,
      prompt,
      seconds,
      words: words.reverse(),
      rejected: rejected.reverse(),
    });
  }

  onDestroy(() => clearInterval(timer));

  function say(kind: NonNullable<Feedback>['kind'], text: string) {
    feedback = { kind, text };
    feedbackId++;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (phase === 'done') return;
    const text = value.trim().replace(/\s+/g, '');
    value = '';
    if (!text) return;
    if (phase === 'ready') start();

    if (!mode.fits(text, prompt)) {
      say('warn', `„${text}“ beginnt nicht mit ${mode.display(prompt)}`);
      return;
    }
    const key = normalize(text);
    if (entries.some((e) => e.key === key)) {
      say('info', `„${text}“ hast du schon`);
      return;
    }

    entries = [{ key, state: 'checking', text }, ...entries];
    const job = lookup(text)
      .then((result) => {
        const own = ownWords[key];
        const next: Entry =
          result.status !== 'unknown'
            ? { key, state: 'found', found: scoreLookup(result) }
            : own
              ? { key, state: 'found', found: { word: own, points: MANUAL_POINTS, source: 'manual' } }
              : { key, state: 'unknown', text };
        entries = entries.map((e) => (e.key === key ? next : e));
        if (next.state === 'found') {
          const f = next.found;
          const label =
            f.source === 'compound' ? 'zusammengesetzt' : f.source === 'manual' ? 'dein Wort' : TIER_LABEL[f.tier!];
          say('good', `+${f.points} ${f.word} · ${label}`);
        } else {
          say('info', `„${text}“ kenne ich nicht – du kannst es am Ende zählen lassen`);
        }
      })
      .catch(() => {
        entries = entries.map((e) => (e.key === key ? { key, state: 'unknown', text } : e));
        say('warn', 'Wörterbuch nicht erreichbar – bist du offline?');
      })
      .finally(() => pending.delete(job));
    pending.add(job);
  }

  function reroll() {
    prompt = mode.newPrompt(prompt);
  }
</script>

<!--
  Layout rule: everything needed while typing (time, score, prompt, feedback,
  input) sits in one compact block at the top. The on-screen keyboard covers
  the bottom of the screen, so it can only hide the word list below.
  tests/keyboard.spec.ts checks this for several phone sizes.
-->
<main class:urgent>
  <div class="status">
    <button class="close" aria-label="Runde abbrechen" onclick={onCancel}>✕</button>
    <div class="prompt" class:long={prompt.length > 2} data-testid="prompt">{mode.display(prompt)}</div>
    <div class="time" data-testid="time" aria-label="{secondsLeft} Sekunden übrig">
      <strong>{secondsLeft}</strong> s
    </div>
    <div class="score" data-testid="score" aria-live="polite"><strong>{score}</strong> Pkt.</div>
  </div>

  <div
    class="bar"
    role="progressbar"
    aria-label="Verbleibende Zeit"
    aria-valuemin="0"
    aria-valuemax={seconds}
    aria-valuenow={secondsLeft}
  >
    <div style:transform="scaleX({fraction})"></div>
  </div>

  <div class="feedback" data-testid="feedback" aria-live="polite">
    {#key feedbackId}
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
      placeholder={phase === 'ready' ? 'Tippe los …' : 'Nächstes Wort'}
      aria-label="Wort eingeben"
      disabled={phase === 'done'}
    />
    <button class="send" type="submit" aria-label="Wort abschicken" disabled={phase === 'done'}>↵</button>
  </form>

  {#if phase === 'ready'}
    <div class="ready">
      <p class="eyebrow">{mode.title}</p>
      <p class="muted">{mode.tagline}. Die Zeit läuft ab dem ersten Wort, seltenere Wörter bringen mehr Punkte.</p>
      <button class="btn" onclick={startFromButton}>Los geht’s</button>
      <button class="btn ghost" onclick={reroll}>Anderer {modeId === 'letter' ? 'Buchstabe' : 'Anfang'}</button>
    </div>
  {:else}
    <div class="words">
      <ul class="chips" data-testid="words">
        {#each entries as e (e.key)}
          {#if e.state === 'found'}
            <li
              class="chip tier-{e.found.tier ?? 2}"
              class:compound={e.found.source === 'compound'}
              class:manual={e.found.source === 'manual'}
            >
              {e.found.word}<small>+{e.found.points}</small>
            </li>
          {:else if e.state === 'checking'}
            <li class="chip checking">{e.text}</li>
          {:else}
            <li class="chip unknown">{e.text}<small>?</small></li>
          {/if}
        {/each}
      </ul>
      {#if phase === 'running'}
        <button class="link stop" onclick={() => void end()}>Runde beenden</button>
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
    animation: pop 0.25s ease-out;
    display: inline;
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

  @keyframes pop {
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

  .ready .muted {
    margin-bottom: 8px;
  }

  /* The only part that may end up under the keyboard; it scrolls on its own. */
  .words {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 4px 0 max(env(safe-area-inset-bottom), 16px);
  }

  .words li {
    animation: pop 0.2s ease-out;
  }

  .chip.checking {
    opacity: 0.55;
  }

  .chip.unknown {
    border-style: dashed;
    color: var(--mist);
  }

  .chip.compound small {
    color: var(--tier-2);
  }

  .chip.manual small {
    color: var(--ok);
  }

  .stop {
    align-self: center;
  }
</style>
