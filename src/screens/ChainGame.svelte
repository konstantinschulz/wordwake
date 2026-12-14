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
  import { checkChainStep, checkKidsStep, isDeadEnd, newChainStart, newKidsStart, type ChainRejection } from '../lib/puzzles';
  import { kidsLevel } from '../lib/rewards';
  import { talkPrompt, type TalkPrompt } from '../lib/talk';
  import type { Round } from '../lib/storage';

  interface Props {
    seconds: number;
    /** Words the player confirmed in earlier rounds (normalized form -> spelling). */
    ownWords: Record<string, string>;
    /** Words the player blocked: they do not count and never start a chain. */
    blocked: Set<string>;
    onFinish: (round: Round) => void;
    onCancel: () => void;
    /** Another length, chosen before the start. */
    onSeconds?: (seconds: number) => void;
    /**
     * Played with children of 4 to 6: no time limit, big letters, simple
     * start words, and made-up words count (Sonnen|hund).
     */
    kids?: boolean;
    /** With children: conversation prompts for the adult (on unless switched off). */
    talk?: boolean;
    onTalk?: (on: boolean) => void;
  }
  let { seconds, ownWords, blocked, onFinish, onCancel, onSeconds, kids = false, talk = true, onTalk }: Props =
    $props();

  /** The current conversation prompt (chain with children). */
  let prompt: TalkPrompt | null = $state(null);

  const mode = untrack(() => (kids ? MODES.kids : MODES.chain));
  // With children, the round lasts until it is ended: a day is long enough.
  const clock = untrack(() => new RoundClock(kids ? 24 * 3600 : seconds, () => void end()));

  type Link =
    | { kind: 'start'; word: string }
    | { kind: 'word'; found: FoundWord }
    | { kind: 'back'; word: string };

  let links: Link[] = $state([]);
  /** The part the next word has to start with. */
  let link = $state<string | null>(null);
  let feedback: Feedback | null = $state(null);
  /** The links before the current one in this chain, for the way back out of a dead end. */
  let trail: string[] = $state([]);
  /** No familiar word continues the current link. */
  let deadEnd = $state(false);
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
    trail = [];
    deadEnd = false;
    // "?start=Feuer" fixes the first start word: for tests, and to replay a reported chain.
    const fixed = links.length === 0 ? new URLSearchParams(location.search).get('start')?.trim() : undefined;
    const exclude = new Set([...used, ...blocked]);
    const word = fixed || (await (kids ? newKidsStart(exclude) : newChainStart(exclude)));
    used.add(word.toLowerCase());
    links = [...links, { kind: 'start', word }];
    link = word;
  }

  function skip() {
    feedback = say('info', link ? `Neuer Anfang – „${link}“ war eine Sackgasse` : 'Neuer Anfang');
    void restart();
  }

  /** Back to the previous link, without losing points: the dead-end word stays in the chain. */
  function back() {
    const previousLink = trail.at(-1);
    if (!previousLink) return;
    trail = trail.slice(0, -1);
    links = [...links, { kind: 'back', word: previousLink }];
    link = previousLink;
    deadEnd = false;
    feedback = say('info', `Zurück zu „${previousLink}“ – ohne Punktabzug`);
    void checkDeadEnd(previousLink, null);
  }

  /**
   * After a new link: if nothing familiar continues it, say so and offer the
   * way back. Waits a moment first, so quick typing does not start a check
   * for every link on the way.
   */
  async function checkDeadEnd(checked: string, message: string | null) {
    const shown = feedback;
    // The chain may move on (or the round end) while this waits.
    const stale = () => link !== checked || clock.phase === 'done';
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (stale()) return;
    const dead = await isDeadEnd(checked, new Set([...used, ...blocked]));
    if (stale()) return;
    deadEnd = dead;
    // The button shows either way; the hint only if nothing newer was said meanwhile.
    if (!dead || feedback !== shown) return;
    const way = trail.length > 0 ? `Zurück zu „${trail.at(-1)}“?` : 'Hol dir einen neuen Anfang.';
    feedback = say('info', `${message ? message + ' – ' : ''}nach „${checked}“ fällt auch uns nichts ein. ${way}`);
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
    const result = await (kids ? checkKidsStep : checkChainStep)(text, link, ownWords);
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
    if (kids && talk) {
      prompt = talkPrompt({ word: result.word, head: link, tail: result.next }, found.length, result.source === 'invented');
    }
    trail = [...trail, link];
    link = result.next;
    deadEnd = false;
    const label = result.tier
      ? TIER_LABEL[result.tier]
      : result.source === 'manual'
        ? 'dein Wort'
        : result.source === 'invented'
          ? 'ausgedacht – schön!'
          : 'zusammengesetzt';
    feedback = say('good', `+${result.points} ${result.word} · ${label} · weiter mit ${result.next}`);
    // With children: the animal grows, and every new one is cheered.
    const level = kidsLevel(found.length);
    if (kids && level.from === found.length) feedback = say('good', `${level.emoji} ${level.cheer}`);
    // Should the hint about a dead end replace this, it keeps what was said about the word.
    void checkDeadEnd(result.next, `+${result.points} ${result.word} · ${label}`);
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
      mode: kids ? 'kids' : 'chain',
      prompt: start?.kind === 'start' ? start.word : '',
      seconds: kids ? 0 : seconds,
      words: found,
      rejected: unknown,
      ...(link ? { open: link } : {}),
    });
  }
</script>

<GameShell
  {clock}
  {seconds}
  {onSeconds}
  title={mode.title}
  tagline={kids
    ? 'Lies das Wort vor, das Kind sagt ein neues, das damit anfängt: Sonne → Sonnenblume → Blumentopf. Du tippst es ein. Ausgedachte Wörter wie Sonnenhund zählen auch. Es gibt keine Zeit – beende die Runde, wann ihr wollt'
    : `${mode.tagline}. Es zählen nur Substantive, also Haustür, aber nicht haushoch. Formen wie Sprache → Sprach|test oder Buch → Bücher|regal sind erlaubt. Kommst du nicht weiter, hol dir einen neuen Anfang`}
  {score}
  {feedback}
  placeholder={link ? `${link}…` : 'Nächstes Wort'}
  onSubmit={submit}
  waiting={!link}
  prompt={kids ? kidsLevel(found.length).emoji : ''}
  untimed={kids}
  large={kids}
  {onCancel}
>
  {#snippet hint()}
    <div class="next">
      {#if link}
        {#if deadEnd && trail.length > 0}
          <!-- In the hint row, which the on-screen keyboard never covers; keeps the input focused. -->
          <button
            class="back-btn"
            data-testid="back"
            aria-label="Zurück zu {trail.at(-1)}"
            onpointerdown={(e) => e.preventDefault()}
            onclick={back}>↩ {trail.at(-1)}</button
          >
        {:else if previous}<span class="muted prev">{previous} →</span>{/if}
        <strong>{link}…</strong>
      {:else}
        <span class="muted">…</span>
      {/if}
    </div>
  {/snippet}

  {#snippet readyActions()}
    {#if kids}
      <label class="talk-option">
        <input type="checkbox" checked={talk} onchange={(e) => onTalk?.(e.currentTarget.checked)} />
        Gesprächsimpulse für dich zeigen: kleine Fragen, die das Kind zum Erzählen bringen
      </label>
    {/if}
  {/snippet}

  {#snippet playActions()}
    <button class="link" onclick={skip} disabled={!link}>Neuer Anfang</button>
  {/snippet}

  {#if prompt}
    <!-- For the adult: a question that turns the word into a conversation. -->
    {#key prompt.text}
      <aside class="talk card pop" data-testid="talk">
        <span class="eyebrow">💬 Gesprächsimpuls</span>
        <p>{prompt.text}</p>
        <p class="muted why">{prompt.why}</p>
      </aside>
    {/key}
  {/if}

  <ol class="chain" data-testid="words">
    {#each links as l, i (i)}
      {#if l.kind === 'start'}
        <li class="start pop">{l.word}</li>
      {:else if l.kind === 'back'}
        <li class="back pop">{l.word}</li>
      {:else}
        <li class="chip pop tier-{l.found.tier ?? 2}" class:compound={l.found.source === 'compound'} class:invented={l.found.source === 'invented'}>
          {l.found.word}<small>+{l.found.points}</small>
        </li>
      {/if}
    {/each}
  </ol>
</GameShell>

<style>
  .talk {
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-color: var(--sun-text);
  }

  .talk p {
    margin: 0;
    line-height: 1.35;
  }

  .talk .why {
    font-size: 0.85rem;
  }

  .talk-option {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 4px 0 8px;
    font-size: 0.95rem;
    line-height: 1.35;
    color: var(--mist);
  }

  .talk-option input {
    width: 20px;
    height: 20px;
    margin: 1px 0 0;
    flex: none;
    accent-color: var(--sun);
  }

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
    color: var(--sun-text);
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

  .chain .back {
    flex-basis: 100%;
    font-size: 0.8rem;
    color: var(--mist);
  }

  .chain .back::before {
    content: '↩ zurück zu ';
  }

  .back-btn {
    flex-shrink: 0;
    min-height: 36px;
    padding: 0 12px;
    border-radius: 999px;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--on-accent);
    background: var(--sun);
  }
</style>
