<script lang="ts">
  import { meaningOf, suggestions, normalize, type Entry, type Tier } from '../lib/dictionary';
  import { ROLE_WORDS, THEMES } from '../lib/themes';
  import { inventedPraise, kidsLevel } from '../lib/rewards';
  import type { Gains } from '../lib/progress';
  import { isChainMode, isSearchMode, isTongueMode, MODES, MANUAL_POINTS, TIER_LABEL } from '../lib/modes';
  import WordSheet from '../components/WordSheet.svelte';
  import { DIRECT, reportContext, SEND_NOTICES, type SendResult } from '../lib/feedback';
  import type { Notice } from '../lib/notice';
  import { chainSuggestions } from '../lib/puzzles';
  import { score, type ReportReason, type Report, type Round } from '../lib/storage';
  import { REVIEW_DAYS, type ReviewUpdate } from '../lib/review';

  interface Props {
    round: Round;
    previousBest: number;
    /** New badges and wake level this round brought. */
    gained?: Gains;
    /** Puzzle words that come back, and the ones awake again after their last reunion. */
    waking?: ReviewUpdate;
    /** The round changed because `word` was confirmed (`add`) or retracted. */
    onChange: (round: Round, word: string, add: boolean) => void;
    /** Words the player blocked (normalized). */
    blocked: Set<string>;
    /** How many reports are noted and not sent yet. */
    reports: number;
    /** `word` was blocked or unblocked; `round` is the round without it, if it counted. */
    onBlock: (word: string, block: boolean, round?: Round) => void;
    onReport: (report: Report) => void;
    onSend: () => Promise<SendResult>;
    onAgain: () => void;
    onHome: () => void;
  }
  let { round, previousBest, gained = { badges: [] }, waking, onChange, blocked, reports, onBlock, onReport, onSend, onAgain, onHome }: Props =
    $props();

  const mode = $derived(MODES[round.mode]);
  const total = $derived(score(round));
  const record = $derived(total > previousBest && previousBest > 0);
  const byTier = $derived(
    ([1, 2, 3, 4] as Tier[])
      .map((tier) => ({ tier, count: round.words.filter((w) => w.tier === tier).length }))
      .filter((t) => t.count > 0),
  );

  const subtitle = $derived(
    [mode.title, mode.display(round.prompt), round.seconds ? `${round.seconds} s` : ''].filter(Boolean).join(' · '),
  );
  // Theme puzzles: the description of each word, for the words not guessed.
  // Zungenspitze: the role words, whose "sie" or "er" belongs to them.
  const themeHints = $derived(
    round.mode === 'equality' || round.mode === 'kita'
      ? new Map(THEMES[round.mode].map((w) => [w.word, w.hint]))
      : round.mode === 'tongue' && round.missed?.some((w) => ROLE_WORDS.some((r) => r.word === w))
        ? new Map(ROLE_WORDS.map((w) => [w.word, w.hint]))
        : null,
  );
  // Chain with children: the animal they reached, and a kind word for the effort.
  const kidsReward = $derived(
    round.mode === 'kids'
      ? {
          level: kidsLevel(round.words.length),
          invented: inventedPraise(round.words.filter((w) => w.source === 'invented').length),
        }
      : null,
  );
  const wordsHeading = $derived(
    isTongueMode(round.mode) ? 'Erraten' : isChainMode(round.mode) ? 'Deine Kette' : 'Deine Wörter',
  );

  // "Wieder wach?": for Zungenspitze the words not guessed, for the search
  // modes familiar words that would have fitted.
  let suggested: Entry[] = $state([]);
  // Wortkette: how the last link could have continued.
  let continuations: Entry[] | null = $state(null);
  $effect(() => {
    const exclude = new Set(round.words.map((w) => normalize(w.word)));
    if (isChainMode(round.mode) && round.open) {
      chainSuggestions(round.open, exclude)
        .then((list) => (continuations = list))
        .catch(() => (continuations = []));
    }
    if (!isSearchMode(round.mode)) return;
    suggestions(round.prompt, exclude)
      .then((list) => (suggested = list))
      .catch(() => (suggested = []));
  });

  // Rare words get a short meaning (Wiktionary): thinking about what a word
  // means helps keep it. Common words need none, and the theme puzzles have
  // their own descriptions.
  const RARE: Tier[] = [3, 4];
  let meanings: Map<string, string[]> = $state(new Map());
  const candidates = $derived([
    ...(round.missed ?? []),
    ...round.words.filter((w) => w.source !== 'manual' && RARE.includes(w.tier ?? 2)).map((w) => w.word),
    ...[...suggested, ...(continuations ?? [])].filter((m) => RARE.includes(m.tier)).map((m) => m.word),
  ]);
  $effect(() => {
    const words = [...new Set(candidates)].filter((w) => !meanings.has(w));
    if (words.length === 0) return;
    void Promise.all(words.map((w) => meaningOf(w).catch(() => undefined))).then((found) => {
      const next = new Map(meanings);
      words.forEach((w, i) => next.set(w, found[i] ?? []));
      meanings = next;
    });
  });
  const meaningFor = (word: string) => {
    const m = meanings.get(word);
    return m?.length ? m : undefined;
  };
  // Rare words found or suggested, with their meaning (the missed ones have theirs in "Wieder wach?").
  const MAX_EXPLAINED = 6;
  const explained = $derived(
    [...new Set(candidates)]
      .filter((w) => !round.missed?.includes(w) && visible(w) && meaningFor(w))
      .slice(0, MAX_EXPLAINED),
  );
  /** The description of a missed word: from the theme list, else its meaning. */
  const missedHint = (word: string) => themeHints?.get(word) ?? meaningFor(word)?.join(' · ');

  // Tapping a word opens a sheet to block or report it.
  let sheet: { word: string; context: string } | null = $state(null);
  let sendMessage = $state<Notice | null>(null);

  const visible = (word: string) => !blocked.has(normalize(word));

  function open(word: string, details: (string | undefined)[]) {
    // Wortkette names its links in the details; the other modes their prompt ("B…").
    const prompt = isChainMode(round.mode) ? undefined : mode.display(round.prompt) || undefined;
    sheet = { word, context: reportContext(round.mode, [prompt, ...details]) };
  }

  function block(blocking: boolean) {
    if (!sheet) return;
    const key = normalize(sheet.word);
    const counted = round.words.some((w) => normalize(w.word) === key);
    onBlock(
      sheet.word,
      blocking,
      blocking && counted ? { ...round, words: round.words.filter((w) => normalize(w.word) !== key) } : undefined,
    );
    sheet = null;
  }

  function report(reason: ReportReason, note: string) {
    if (!sheet) return;
    onReport({ word: sheet.word, reason, context: sheet.context, date: new Date().toISOString(), ...(note ? { note } : {}) });
    sheet = null;
    sendMessage = null;
  }

  async function send() {
    const result = await onSend();
    sendMessage = SEND_NOTICES[result];
  }

  /** Wortkette: words confirmed here (saved for future chains, not added to this one). */
  let confirmed: string[] = $state([]);

  function accept(text: string) {
    if (isChainMode(round.mode)) {
      // The word did not continue the chain during the round, so it is not
      // added to it; it counts from the next chain on.
      confirmed = [...confirmed, text];
      onChange({ ...round, rejected: round.rejected.filter((r) => r !== text) }, text, true);
      return;
    }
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
    <span class="eyebrow">{subtitle}</span>
    {#if kidsReward}
      <!-- With children: an animal for the words found, stars, and praise for the effort. -->
      <div class="reward" data-testid="reward">
        <span class="animal pop" aria-hidden="true">{kidsReward.level.emoji}</span>
        <p class="praise">{kidsReward.level.praise}</p>
        {#if round.words.length > 0}
          <p class="stars" aria-label="{round.words.length} {round.words.length === 1 ? 'Stern' : 'Sterne'}">
            {'⭐'.repeat(Math.min(round.words.length, 20))}{round.words.length > 20 ? ` +${round.words.length - 20}` : ''}
          </p>
        {/if}
        {#if kidsReward.invented}<p class="muted">{kidsReward.invented}</p>{/if}
      </div>
    {/if}
    <!-- A new record or wake level: the sun rises behind the points. -->
    <div class="total" class:small={kidsReward} class:sunrise={record || gained.level}>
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

  {#if gained.level || gained.badges.length > 0}
    <!-- What the round brought beyond its points. -->
    <section class="gains card" data-testid="gains">
      {#if gained.level}
        <p class="pop"><span class="gain-emoji">{gained.level.emoji}</span> Neuer Wachheitsgrad: <strong>{gained.level.title}</strong>!</p>
      {/if}
      {#each gained.badges as badge (badge.id)}
        <p class="pop">
          <span class="gain-emoji">{badge.emoji}</span>
          <span>Neues Abzeichen: <strong>{badge.title}</strong><br /><span class="muted small">{badge.text}</span></span>
        </p>
      {/each}
    </section>
  {/if}

  {#if round.words.length > 0}
    <section>
      <h2>{wordsHeading}</h2>
      <ul class="chips" class:chain={isChainMode(round.mode)}>
        {#each round.words as w, i (w.word)}
          {#if w.source === 'manual'}
            <li class="chip manual">
              {w.word}<small>+{w.points}</small>
              <button class="undo" aria-label="{w.word} nicht mehr zählen" onclick={() => retract(i)}>✕</button>
            </li>
          {:else}
            <li>
              <button
                class="chip tier-{w.tier ?? 2}"
                onclick={() => open(w.word, [w.link && `nach ${w.link}`, w.next && `weiter mit ${w.next}`])}
                >{w.word}<small>+{w.points}</small></button
              >
            </li>
          {/if}
        {/each}
      </ul>
    </section>
  {/if}

  {#if round.rejected.length > 0 || confirmed.length > 0}
    <section>
      <h2>Nicht im Wörterbuch</h2>
      <p class="muted small">
        {#if isChainMode(round.mode)}
          Ist doch ein Wort? Tippe es an, dann zählt es in künftigen Ketten.
        {:else}
          Ist doch ein Wort? Tippe es an, dann zählt es {MANUAL_POINTS} Punkt – auch in allen künftigen Runden.
        {/if}
      </p>
      <ul class="chips">
        {#each round.rejected as text (text)}
          <li>
            <button class="chip unknown" onclick={() => accept(text)}
              >{text}<small>{isChainMode(round.mode) ? '+ merken' : '+ zählen'}</small></button
            >
          </li>
        {/each}
        {#each confirmed as text (text)}
          <li class="chip manual">{text}<small>✓ gemerkt</small></li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if waking?.awakened.length}
    <section class="card awake" data-testid="awakened">
      <h2>Jetzt wach 🌅</h2>
      <p class="muted small">Neulich verpasst, seitdem {REVIEW_DAYS.length}-mal wiedererkannt – diese Wörter sitzen:</p>
      <ul class="chips">
        {#each waking.awakened as word (word)}<li class="chip tier-1">{word}</li>{/each}
      </ul>
    </section>
  {/if}

  {#if round.missed?.length}
    <section>
      <h2>Wieder wach?</h2>
      <p class="muted small">Diese Wörter hast du nicht erraten:</p>
      {#if themeHints || round.missed.some((w) => missedHint(w))}
        <!-- Each word with its description or meaning, to learn from. -->
        <ul class="glossary" data-testid="glossary">
          {#each round.missed.filter(visible) as word (word)}
            <li>
              <button class="chip" onclick={() => open(word, ['Rätselwort'])}>{word}</button>
              {#if missedHint(word)}<span class="muted small">{missedHint(word)}</span>{/if}
            </li>
          {/each}
        </ul>
      {:else}
        <ul class="chips">
          {#each round.missed.filter(visible) as word (word)}
            <li><button class="chip" onclick={() => open(word, ['Rätselwort'])}>{word}</button></li>
          {/each}
        </ul>
      {/if}
      {#if waking?.scheduled.length}
        <p class="muted small comes-back" data-testid="comes-back">
          🌱 {waking.scheduled.length === 1 ? 'Das Wort kommt' : 'Sie kommen'} morgen in einer Runde wieder, dann nach {REVIEW_DAYS[1]} und {REVIEW_DAYS[2]} Tagen. Wer ein Wort
          mit Abstand wieder abruft, behält es.
        </p>
      {/if}
    </section>
  {:else if continuations}
    <section data-testid="continuations">
      <h2>Wieder wach?</h2>
      {#if continuations.length > 0}
        <p class="muted small">So hätte es nach <strong class="open">{round.open}…</strong> weitergehen können:</p>
        <ul class="chips">
          {#each continuations.filter((m) => visible(m.word)) as m (m.word)}
            <li>
              <button class="chip tier-{m.tier}" onclick={() => open(m.word, [`Vorschlag nach ${round.open}`])}
                >{[m.word, ...(m.variants ?? [])].join(' · ')}</button
              >
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted small">
          Nach <strong class="open">{round.open}…</strong> wäre auch uns nichts eingefallen – eine echte Sackgasse.
        </p>
      {/if}
    </section>
  {:else if suggested.length > 0}
    <section>
      <h2>Wieder wach?</h2>
      <p class="muted small">Diese Wörter hättest du auch finden können:</p>
      <ul class="chips">
        {#each suggested.filter((m) => visible(m.word)) as m (m.word)}
          <li><button class="chip tier-{m.tier}" onclick={() => open(m.word, ['Vorschlag'])}>{m.word}</button></li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if explained.length > 0}
    <section data-testid="meanings">
      <h2>Kurz erklärt</h2>
      <p class="muted small">Seltene Wörter dieser Runde – was bedeuten sie?</p>
      <dl class="explained">
        {#each explained as word (word)}
          <dt>{word}</dt>
          <dd class="muted small">{meaningFor(word)?.join(' · ')}</dd>
        {/each}
      </dl>
      <p class="muted small source">Bedeutungen: Wiktionary (CC BY-SA 4.0)</p>
    </section>
  {/if}

  {#if round.words.length > 0 || continuations?.length || suggested.length || round.missed?.length}
    <p class="muted small tip">Ein Wort stimmt nicht? Tippe es an, um es für dich zu sperren oder zu melden.</p>
  {/if}

  {#if reports > 0 || sendMessage}
    <section class="card reports" role="status">
      {#if reports > 0}
        <p>{reports === 1 ? '1 Meldung' : `${reports} Meldungen`} vorgemerkt.</p>
        <button class="btn ghost" onclick={send}>{DIRECT ? 'Jetzt senden' : 'Jetzt teilen'}</button>
      {/if}
      {#if sendMessage}<p class="sent notice {sendMessage.tone}">{sendMessage.text}</p>{/if}
    </section>
  {/if}

  <div class="actions">
    <button class="btn" onclick={onAgain}>Nochmal</button>
    <button class="btn ghost" onclick={onHome}>Spielauswahl</button>
  </div>
</main>

{#if sheet}
  <WordSheet
    word={sheet.word}
    context={sheet.context}
    meaning={meaningFor(sheet.word)}
    blocked={blocked.has(normalize(sheet.word))}
    chain={isChainMode(round.mode)}
    onBlock={block}
    onReport={report}
    onClose={() => (sheet = null)}
  />
{/if}

<style>
  .comes-back {
    margin-top: 14px;
  }

  .tip {
    text-align: center;
    margin: -10px 0 0;
  }

  .reports {
    padding: 14px 16px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .reports p {
    margin: 0;
  }

  .reports .sent {
    flex-basis: 100%;
    margin-top: 0;
  }

  button.chip {
    cursor: pointer;
  }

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
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 10px;
  }

  .total.sunrise::before {
    content: '';
    position: absolute;
    z-index: -1;
    left: 50%;
    top: 0;
    width: 200px;
    height: 200px;
    margin: -60px 0 0 -100px;
    border-radius: 50%;
    background: radial-gradient(circle, rgb(246 178 94 / 0.5), rgb(224 120 90 / 0.22) 45%, transparent 70%);
    animation: sunrise 1.6s var(--ease-out) both;
  }

  @keyframes sunrise {
    from {
      opacity: 0;
      transform: translateY(70px) scale(0.6);
    }
  }

  .total strong {
    font-family: var(--serif);
    font-size: 5rem;
    line-height: 1;
    color: var(--sun-text);
  }

  .breakdown span + span::before {
    content: ' · ';
    color: var(--mist);
  }

  .record {
    color: var(--sun-text);
    font-weight: 700;
  }

  .tier-1 { color: var(--tier-1); }
  .tier-2 { color: var(--tier-2); }
  .tier-3 { color: var(--tier-3); }
  .tier-4 { color: var(--tier-4); }
  .chip { color: var(--text); }

  h2 {
    font-size: 1.25rem;
    margin-bottom: 10px;
  }

  .small {
    font-size: 0.9rem;
    margin: -4px 0 10px;
  }

  .open {
    font-family: var(--serif);
    color: var(--sun-text);
  }

  .chip.unknown {
    border-style: dashed;
    color: var(--mist);
  }

  .chip.unknown small {
    color: var(--sun-text);
  }

  .chip.manual small {
    color: var(--ok);
  }

  /* Wortkette: arrows between the links. */
  .gains {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border-color: var(--sun-text);
  }

  .gains p {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    line-height: 1.35;
  }

  .gain-emoji {
    font-size: 2rem;
    line-height: 1;
  }

  .reward {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    margin: 10px 0 6px;
  }

  .animal {
    font-size: 5.5rem;
    line-height: 1.1;
  }

  .praise {
    margin: 0;
    font-size: 1.2rem;
    line-height: 1.35;
    text-align: center;
  }

  .stars {
    margin: 0;
    font-size: 1.3rem;
    letter-spacing: 2px;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .total.small strong {
    font-size: 2.4rem;
  }

  .explained {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .explained dt {
    font-weight: 600;
    margin-top: 8px;
  }

  .explained dd {
    margin: 0;
    line-height: 1.35;
  }

  .source {
    margin-top: 10px;
    font-size: 0.75rem;
  }

  .glossary {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .glossary li {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .chips.chain {
    column-gap: 22px;
  }

  .chips.chain li {
    position: relative;
  }

  .chips.chain li + li::before {
    content: '→';
    position: absolute;
    left: -17px;
    color: var(--mist);
  }

  .undo {
    font-size: 0.7rem;
    color: var(--mist);
    padding: 0 0 0 2px;
  }

  .actions {
    margin-top: auto;
    /* Each button as wide as its label, the spare room shared equally. */
    display: flex;
    gap: 10px;
    position: sticky;
    bottom: max(env(safe-area-inset-bottom), 12px);
  }

  .actions .btn {
    flex: 1 1 auto;
  }

  /* The words scroll under the buttons: frosted, so the buttons stay clear. */
  .actions::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: -28px -18px calc(-1 * max(env(safe-area-inset-bottom), 18px));
    background: var(--frost);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    mask-image: linear-gradient(to bottom, transparent, #000 40%);
    -webkit-mask-image: linear-gradient(to bottom, transparent, #000 40%);
  }
</style>
