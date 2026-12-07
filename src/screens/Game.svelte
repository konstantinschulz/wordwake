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

  // Ring geometry
  const R = 52;
  const C = 2 * Math.PI * R;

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

<main class:urgent>
  <div class="top">
    <button class="close" aria-label="Runde abbrechen" onclick={onCancel}>✕</button>
    <span class="eyebrow">{mode.title}</span>
    <span class="score" aria-live="polite"><strong>{score}</strong> Pkt.</span>
  </div>

  <div class="dial">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r={R} class="track" />
      <circle
        cx="60"
        cy="60"
        r={R}
        class="progress"
        stroke-dasharray={C}
        stroke-dashoffset={C * (1 - fraction)}
      />
    </svg>
    <div class="prompt" class:long={prompt.length > 2}>{mode.display(prompt)}</div>
    <div class="time" aria-label="{secondsLeft} Sekunden übrig">{secondsLeft}</div>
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

  <div class="feedback" aria-live="polite">
    {#key feedbackId}
      {#if feedback}<span class={feedback.kind}>{feedback.text}</span>{/if}
    {/key}
  </div>

  {#if phase === 'ready'}
    <div class="ready">
      <button class="btn" onclick={startFromButton}>Los geht’s</button>
      <button class="btn ghost" onclick={reroll}>Anderer {modeId === 'letter' ? 'Buchstabe' : 'Anfang'}</button>
      <p class="muted">Die Zeit läuft ab dem ersten Wort. Seltenere Wörter bringen mehr Punkte.</p>
    </div>
  {:else}
    <ul class="chips found">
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
  {/if}
</main>

<style>
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .top {
    display: grid;
    grid-template-columns: 44px 1fr auto;
    align-items: center;
    gap: 8px;
  }

  .top .eyebrow {
    text-align: center;
  }

  .close {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--faint);
    color: var(--mist);
    font-size: 1rem;
  }

  .score {
    color: var(--mist);
    font-variant-numeric: tabular-nums;
  }

  .score strong {
    font-family: var(--serif);
    font-size: 1.5rem;
    color: var(--paper);
  }

  .dial {
    position: relative;
    width: min(46vw, 200px);
    aspect-ratio: 1;
    margin: 0 auto;
    display: grid;
    place-items: center;
  }

  .dial svg {
    position: absolute;
    inset: 0;
    transform: rotate(-90deg);
  }

  .track {
    fill: none;
    stroke: var(--line);
    stroke-width: 6;
  }

  .progress {
    fill: none;
    stroke: var(--sun);
    stroke-width: 6;
    stroke-linecap: round;
    transition: stroke-dashoffset 0.1s linear, stroke 0.3s ease;
  }

  .urgent .progress {
    stroke: var(--dawn);
  }

  .prompt {
    font-family: var(--serif);
    font-weight: 700;
    font-size: clamp(3.2rem, 15vw, 5rem);
    line-height: 1;
  }

  .prompt.long {
    font-size: clamp(2rem, 9vw, 2.8rem);
  }

  .time {
    position: absolute;
    bottom: 16%;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--mist);
    font-variant-numeric: tabular-nums;
  }

  .urgent .time {
    color: var(--dawn);
    animation: pulse 1s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.4;
    }
  }

  .entry {
    display: flex;
    gap: 8px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 56px;
    padding: 0 18px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: rgba(251, 244, 234, 0.95);
    color: var(--night);
    font: inherit;
    font-size: 1.3rem; /* ≥16px, so iOS does not zoom in */
    outline: none;
  }

  input:focus {
    box-shadow: 0 0 0 3px rgba(246, 178, 94, 0.55);
  }

  input::placeholder {
    color: #8a8aa3;
  }

  .send {
    width: 56px;
    border-radius: var(--radius);
    background: var(--sun);
    color: var(--night);
    font-size: 1.4rem;
    font-weight: 700;
  }

  .feedback {
    min-height: 1.4em;
    font-size: 0.95rem;
    text-align: center;
  }

  .feedback span {
    animation: pop 0.25s ease-out;
    display: inline-block;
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
      transform: translateY(4px);
      opacity: 0;
    }
  }

  .ready {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 8px;
  }

  .ready p {
    text-align: center;
    font-size: 0.92rem;
    line-height: 1.4;
    margin: 6px 12px 0;
  }

  .found {
    overflow-y: auto;
    align-content: flex-start;
  }

  .found li {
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
    margin-top: auto;
  }
</style>
