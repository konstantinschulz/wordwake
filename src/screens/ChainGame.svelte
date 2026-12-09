<!--
  "Wortkette": every word starts with the last part of the previous one,
  Haus → Haustür → Türklinke → Klinkenputzer → …
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import GameShell from '../components/GameShell.svelte';
  import { feedback as say, RoundClock, type Feedback } from '../lib/clock.svelte';
  import { normalize } from '../lib/dictionary';
  import { MODES, TIER_LABEL, type FoundWord } from '../lib/modes';
  import { checkChainStep, newChainStart, type ChainRejection } from '../lib/puzzles';
  import type { Round } from '../lib/storage';

  interface Props {
    seconds: number;
    /** Words the player confirmed in earlier rounds (normalized form -> spelling). */
    ownWords: Record<string, string>;
    /** Words the player blocked: they do not count and never start a chain. */
    blocked: Set<string>;
    onFinish: (round: Round) => void;
    onCancel: () => void;
  }
  let { seconds, ownWords, blocked, onFinish, onCancel }: Props = $props();

  const mode = MODES.chain;
  const clock = untrack(() => new RoundClock(seconds, () => void end()));

  type Link = { kind: 'start'; word: string } | { kind: 'word'; found: FoundWord };

  let links: Link[] = $state([]);
  /** The part the next word has to start with. */
  let link = $state<string | null>(null);
  let feedback: Feedback | null = $state(null);
  /** Words not known to the dictionary; the player can confirm them after the round. */
  let unknown: string[] = [];

  const used = new Set<string>();
  // Words are checked one after another: each one depends on the previous.
  let queue: Promise<void> = Promise.resolve();

  const found = $derived(links.flatMap((l) => (l.kind === 'word' ? [l.found] : [])));
  const score = $derived(found.reduce((sum, w) => sum + w.points, 0));
  const previous = $derived.by(() => {
    const last = links.at(-1);
    return last?.kind === 'word' ? last.found.word : null;
  });

  void restart();

  /** Begins a new chain with a fresh start word. */
  async function restart() {
    link = null;
    const word = await newChainStart(new Set([...used, ...blocked]));
    used.add(word.toLowerCase());
    links = [...links, { kind: 'start', word }];
    link = word;
  }

  function skip() {
    feedback = say('info', link ? `Neuer Anfang – „${link}“ war eine Sackgasse` : 'Neuer Anfang');
    void restart();
  }

  function submit(text: string) {
    queue = queue.then(() => step(text));
  }

  async function step(text: string) {
    if (!link || clock.phase === 'done') return;
    const key = normalize(text);
    if (used.has(key)) {
      feedback = say('info', `„${text}“ hattest du schon`);
      return;
    }
    if (blocked.has(key)) {
      feedback = say('warn', `„${text}“ hast du gesperrt – es zählt nicht`);
      return;
    }
    const result = await checkChainStep(text, link, ownWords);
    if (!result.ok) {
      if (result.reason === 'unknown' && !unknown.some((u) => normalize(u) === key)) unknown.push(text);
      feedback = say(result.reason === 'unknown' ? 'info' : 'warn', rejection(result.reason, text, link));
      return;
    }
    used.add(key);
    const entry: FoundWord = {
      word: result.word,
      points: result.points,
      source: result.source,
      tier: result.tier,
      link,
      next: result.next,
    };
    links = [...links, { kind: 'word', found: entry }];
    link = result.next;
    const label = result.tier
      ? TIER_LABEL[result.tier]
      : result.source === 'manual'
        ? 'dein Wort'
        : 'zusammengesetzt';
    feedback = say('good', `+${result.points} ${result.word} · ${label} · weiter mit ${result.next}`);
  }

  function rejection(reason: ChainRejection, text: string, link: string): string {
    switch (reason) {
      case 'start':
        return `„${text}“ beginnt nicht mit ${link}`;
      case 'noun':
        return `„${text}“ ist kein Substantiv – die Kette braucht Substantive`;
      case 'unknown':
        return `„${text}“ kenne ich nicht – du kannst es am Ende bestätigen`;
      case 'compound':
        return `„${text}“ ist kein zusammengesetztes Wort mit ${link}`;
    }
  }

  async function end() {
    await queue;
    const start = links.find((l) => l.kind === 'start');
    onFinish({
      id: crypto.randomUUID?.() ?? String(Date.now()),
      date: new Date().toISOString(),
      mode: 'chain',
      prompt: start?.kind === 'start' ? start.word : '',
      seconds,
      words: found,
      rejected: unknown,
      ...(link ? { open: link } : {}),
    });
  }
</script>

<GameShell
  {clock}
  title={mode.title}
  tagline="{mode.tagline}. Es zählen nur Substantive, also Haustür, aber nicht haushoch. Formen wie Sprache → Sprach|test oder Buch → Bücher|regal sind erlaubt. Kommst du nicht weiter, hol dir einen neuen Anfang"
  {score}
  {feedback}
  placeholder={link ? `${link}…` : 'Nächstes Wort'}
  onSubmit={submit}
  {onCancel}
>
  {#snippet hint()}
    <div class="next">
      {#if link}
        {#if previous}<span class="muted prev">{previous} →</span>{/if}
        <strong>{link}…</strong>
      {:else}
        <span class="muted">…</span>
      {/if}
    </div>
  {/snippet}

  {#snippet playActions()}
    <button class="link" onclick={skip} disabled={!link}>Neuer Anfang</button>
  {/snippet}

  <ol class="chain" data-testid="words">
    {#each links as l, i (i)}
      {#if l.kind === 'start'}
        <li class="start pop">{l.word}</li>
      {:else}
        <li class="chip pop tier-{l.found.tier ?? 2}" class:compound={l.found.source === 'compound'}>
          {l.found.word}<small>+{l.found.points}</small>
        </li>
      {/if}
    {/each}
  </ol>
</GameShell>

<style>
  .next {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 10px;
    min-height: 46px;
    overflow: hidden;
    white-space: nowrap;
  }

  .next strong {
    font-family: var(--serif);
    font-size: 2.2rem;
    color: var(--sun);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .prev {
    font-size: 1rem;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 1;
  }

  .chain {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .chain .start {
    flex-basis: 100%;
    font-size: 0.8rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--mist);
  }

  .chain .start::before {
    content: 'Start: ';
  }

  .chain .start:not(:first-child) {
    margin-top: 8px;
  }
</style>
