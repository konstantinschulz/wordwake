<!-- "Anfangsbuchstabe" and "Wortanfang": find as many fitting words as possible. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import GameShell from '../components/GameShell.svelte';
  import { feedback as say, RoundClock, type Feedback } from '../lib/clock.svelte';
  import { fileLetter, loadLetter, lookup, normalize } from '../lib/dictionary';
  import { MANUAL_POINTS, scoreLookup, SEARCH_MODES, TIER_LABEL, type FoundWord, type SearchModeId } from '../lib/modes';
  import type { Round } from '../lib/storage';

  interface Props {
    mode: SearchModeId;
    seconds: number;
    /** Words the player confirmed in earlier rounds (normalized form -> spelling). */
    ownWords: Record<string, string>;
    /** Words the player blocked: they do not count. */
    blocked: Set<string>;
    onFinish: (round: Round) => void;
    onCancel: () => void;
    /** Another length, chosen before the start. */
    onSeconds?: (seconds: number) => void;
  }
  let { mode: modeId, seconds, ownWords, blocked, onFinish, onCancel, onSeconds }: Props = $props();

  // The parent remounts this component for every round, so props are fixed.
  const mode = untrack(() => SEARCH_MODES[modeId]);

  type Entry =
    | { key: string; state: 'checking'; text: string }
    | { key: string; state: 'found'; found: FoundWord }
    | { key: string; state: 'unknown'; text: string };

  let prompt = $state(mode.newPrompt());
  let entries: Entry[] = $state([]);
  let feedback: Feedback | null = $state(null);
  const pending = new Set<Promise<void>>();
  const clock = untrack(() => new RoundClock(seconds, () => void end()));

  // The word file of the letter, loaded before the start: on a slow connection
  // the clock waits for it ("Einen Moment …") instead of eating into the round.
  let loadedFor = $state('');
  $effect(() => {
    const current = prompt;
    void loadLetter(fileLetter(normalize(current)))
      .catch(() => undefined) // offline without the file: words are checked as unknown, as before
      .then(() => {
        if (prompt === current) loadedFor = current;
      });
  });

  const score = $derived(entries.reduce((sum, e) => sum + (e.state === 'found' ? e.found.points : 0), 0));

  async function end() {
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

  function submit(text: string) {
    if (!mode.fits(text, prompt)) {
      feedback = say('warn', `„${text}“ beginnt nicht mit ${mode.display(prompt)}`);
      return;
    }
    const key = normalize(text);
    if (entries.some((e) => e.key === key)) {
      feedback = say('info', `„${text}“ hast du schon`);
      return;
    }
    if (blocked.has(key)) {
      feedback = say('warn', `„${text}“ hast du gesperrt – es zählt nicht`);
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
          feedback = say('good', `+${f.points} ${f.word} · ${label}`);
        } else {
          feedback = say('info', `„${text}“ kenne ich nicht – du kannst es am Ende zählen lassen`);
        }
      })
      .catch(() => {
        entries = entries.map((e) => (e.key === key ? { key, state: 'unknown', text } : e));
        feedback = say('warn', 'Wörterbuch nicht erreichbar – bist du offline?');
      })
      .finally(() => pending.delete(job));
    pending.add(job);
  }
</script>

<GameShell
  {clock}
  {seconds}
  {onSeconds}
  title={mode.title}
  tagline="{mode.tagline}. Die Zeit läuft ab dem ersten Wort, seltenere Wörter bringen mehr Punkte"
  prompt={mode.display(prompt)}
  {score}
  {feedback}
  onSubmit={submit}
  waiting={loadedFor !== prompt}
  {onCancel}
>
  {#snippet readyActions()}
    <button class="btn ghost" onclick={() => (prompt = mode.newPrompt(prompt))}>
      Anderer {modeId === 'letter' ? 'Buchstabe' : 'Anfang'}
    </button>
  {/snippet}

  <ul class="chips" data-testid="words">
    {#each entries as e (e.key)}
      {#if e.state === 'found'}
        <li
          class="chip pop tier-{e.found.tier ?? 2}"
          class:compound={e.found.source === 'compound'}
          class:manual={e.found.source === 'manual'}
        >
          {e.found.word}<small>+{e.found.points}</small>
        </li>
      {:else if e.state === 'checking'}
        <li class="chip pop checking">{e.text}</li>
      {:else}
        <li class="chip pop unknown">{e.text}<small>?</small></li>
      {/if}
    {/each}
  </ul>
</GameShell>
