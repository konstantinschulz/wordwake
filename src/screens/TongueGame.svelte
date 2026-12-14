<!--
  "Zungenspitze": a familiar but not everyday word appears letter by letter.
  The earlier the player guesses it, the more points.
-->
<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import GameShell from '../components/GameShell.svelte';
  import LetterTiles from '../components/LetterTiles.svelte';
  import { feedback as say, RoundClock, type Feedback } from '../lib/clock.svelte';
  import { MODES, type FoundWord } from '../lib/modes';
  import {
    checkTongueGuess,
    newThemePuzzle,
    newTonguePuzzle,
    REVEAL_MS,
    reviewPuzzle,
    tonguePoints,
    type TonguePuzzle,
  } from '../lib/puzzles';
  import type { ReviewItem } from '../lib/review';
  import type { ThemeId } from '../lib/themes';
  import type { Round } from '../lib/storage';

  interface Props {
    seconds: number;
    /** Words the player blocked: never a puzzle. */
    blocked: Set<string>;
    onFinish: (round: Round) => void;
    onCancel: () => void;
    /** Another length, chosen before the start. */
    onSeconds?: (seconds: number) => void;
    /** Theme puzzles: words from a theme list, each with a description. */
    theme?: ThemeId;
    /** Words missed some days ago that are due again: they come back in between. */
    due?: ReviewItem[];
    /** Zungenspitze: the chance of an uncommon word, grown with the player (difficulty.ts). */
    rareShare?: number;
  }
  let { seconds, blocked, onFinish, onCancel, onSeconds, theme, due = [], rareShare }: Props = $props();

  const mode = untrack(() => (theme ? MODES[theme] : MODES.tongue));
  const freshPuzzle = (exclude: Set<string>) =>
    theme ? newThemePuzzle(theme, exclude) : newTonguePuzzle(exclude, untrack(() => rareShare));

  // Every second puzzle is a word that is due again, at most REVIEWS_PER_ROUND:
  // the round stays mostly new words, and the old ones come back in between.
  const REVIEWS_PER_ROUND = 3;
  const reviews = untrack(() => due.filter((r) => !blocked.has(r.word.toLowerCase())).slice(0, REVIEWS_PER_ROUND));
  let puzzleCount = 0;
  function newPuzzle(exclude: Set<string>): Promise<TonguePuzzle> {
    const item = puzzleCount++ % 2 === 1 ? reviews.shift() : undefined;
    return item ? reviewPuzzle(item.word, item.hint) : freshPuzzle(exclude);
  }
  const clock = untrack(() => new RoundClock(seconds, end));

  let puzzle = $state<TonguePuzzle | null>(null);
  let revealed = $state(1);
  let solved: FoundWord[] = $state([]);
  let missed: string[] = $state([]);
  let feedback: Feedback | null = $state(null);

  // Words already shown this round, and blocked ones: neither comes up again.
  const used = untrack(() => new Set<string>([...blocked, ...due.map((r) => r.word.toLowerCase())]));
  let puzzleStart = 0;
  let upcoming = newPuzzle(used);
  let ticker: ReturnType<typeof setInterval> | undefined;

  const score = $derived(solved.reduce((sum, w) => sum + w.points, 0));
  const shown = $derived(new Set(puzzle?.order.slice(0, revealed) ?? []));
  const letters = $derived(puzzle ? [...puzzle.answer.word.toUpperCase()] : []);

  // Load the first word before the round starts.
  void advance();

  async function advance() {
    puzzle = null;
    const next = await upcoming;
    used.add(next.answer.word.toLowerCase());
    upcoming = newPuzzle(used);
    if (clock.phase === 'done') return;
    puzzle = next;
    revealed = 1;
    puzzleStart = performance.now();
  }

  function start() {
    puzzleStart = performance.now();
    ticker = setInterval(tick, 100);
  }

  function tick() {
    if (!puzzle || clock.phase !== 'running') return;
    const steps = 1 + Math.floor((performance.now() - puzzleStart) / REVEAL_MS);
    if (steps > letters.length) giveUp();
    else revealed = steps;
  }

  function giveUp() {
    if (!puzzle) return;
    missed = [...missed, puzzle.answer.word];
    feedback = say('info', `Gesucht war: ${puzzle.answer.word}`);
    void advance();
  }

  async function submit(text: string) {
    const current = puzzle;
    if (!current) return;
    const hidden = letters.length - revealed;
    const hit = await checkTongueGuess(text, current, revealed);
    if (puzzle !== current) return; // already moved on
    if (!hit) {
      feedback = say('warn', `„${text}“ ist es nicht`);
      return;
    }
    const points = tonguePoints(hidden);
    solved = [...solved, { word: hit.word, points, source: 'word', tier: hit.tier }];
    const also = hit.word === current.answer.word ? '' : ` (gesucht war ${current.answer.word})`;
    feedback = say('good', `+${points} ${hit.word}${also}`);
    void advance();
  }

  function end() {
    clearInterval(ticker);
    const open = puzzle && revealed > 1 ? [puzzle.answer.word] : [];
    onFinish({
      id: crypto.randomUUID?.() ?? String(Date.now()),
      date: new Date().toISOString(),
      mode: mode.id,
      prompt: '',
      seconds,
      words: solved,
      rejected: [],
      missed: [...missed, ...open],
    });
  }

  onDestroy(() => clearInterval(ticker));
</script>

<GameShell
  {clock}
  {seconds}
  {onSeconds}
  title={mode.title}
  tagline={theme
    ? `${mode.tagline}. Alle ${REVEAL_MS / 1000} Sekunden erscheint ein weiterer Buchstabe – wer früh errät, bekommt mehr Punkte`
    : `${mode.tagline}. Alle ${REVEAL_MS / 1000} Sekunden erscheint ein weiterer Buchstabe. Je mehr du errätst, desto seltener werden die Wörter`}
  {score}
  {feedback}
  placeholder="Welches Wort?"
  onSubmit={(text) => void submit(text)}
  onStart={start}
  waiting={!puzzle}
  {onCancel}
>
  {#snippet hint()}
    {#if puzzle?.review}
      <p class="review-tag" data-testid="review-tag">🌱 Wiedersehen: neulich verpasst</p>
    {/if}
    {#if puzzle}
      <LetterTiles word={puzzle.answer.word} {shown} />
    {:else}
      <div class="waiting muted">…</div>
    {/if}
    {#if puzzle?.hint}<p class="theme-hint" data-testid="theme-hint">{puzzle.hint}</p>{/if}
  {/snippet}

  {#snippet playActions()}
    <button class="link" onclick={giveUp} disabled={!puzzle}>Weiß nicht</button>
  {/snippet}

  <ul class="chips" data-testid="words">
    {#each solved as w (w.word)}
      <li class="chip pop tier-{w.tier ?? 2}">{w.word}<small>+{w.points}</small></li>
    {/each}
    {#each missed as word (word)}
      <li class="chip pop missed">{word}</li>
    {/each}
  </ul>
</GameShell>

<style>
  .review-tag {
    margin: 0 0 8px;
    text-align: center;
    font-size: 0.85rem;
    color: var(--sun-text);
  }

  .waiting {
    min-height: 46px;
    display: grid;
    place-items: center;
  }

  .theme-hint {
    margin: 8px 0 0;
    text-align: center;
    font-size: 0.95rem;
    line-height: 1.3;
    color: var(--mist);
  }
</style>
