<script lang="ts">
  import Home from './screens/Home.svelte';
  import SearchGame from './screens/SearchGame.svelte';
  import TongueGame from './screens/TongueGame.svelte';
  import ChainGame from './screens/ChainGame.svelte';
  import Result from './screens/Result.svelte';
  import Data from './screens/Data.svelte';
  import Badges from './screens/Badges.svelte';
  import DailyGame from './screens/DailyGame.svelte';
  import About from './screens/About.svelte';
  import Privacy from './screens/Privacy.svelte';
  import { gains, wakefulness, type Gains } from './lib/progress';
  import { setSky, sky, skyLevel } from './lib/sky.svelte';
  import { applyTheme } from './lib/theme';
  import { shareReminderState } from './lib/notify';
  import { sendReports, type SendResult } from './lib/feedback';
  import {
    best,
    blockedSet,
    keepData,
    load,
    save,
    setBlockedWord,
    setOwnWord,
    type Report,
    type Round,
    type SavedState,
  } from './lib/storage';
  import { isSearchMode, type ModeId } from './lib/modes';
  import { dayKey } from './lib/daily';
  import { rareShare } from './lib/difficulty';
  import { dueReviews, updateReviews, type ReviewUpdate } from './lib/review';

  type Screen =
    | { name: 'home' }
    | { name: 'game'; mode: ModeId; key: number }
    | { name: 'result'; round: Round; previousBest: number; gained: Gains; waking: ReviewUpdate }
    | { name: 'data' }
    | { name: 'badges' }
    | { name: 'daily' }
    | { name: 'about'; from: 'home' | 'data' }
    | { name: 'privacy'; from: 'home' | 'data' };

  let saved: SavedState = $state(load());
  let screen: Screen = $state({ name: 'home' });

  // Saving failed (storage full or blocked): a notice on every screen until it works again.
  let saveFailed = $state(false);

  function update(next: SavedState) {
    saved = next;
    saveFailed = !save(next);
  }

  function play(mode: ModeId) {
    sky.boost = 0;
    screen = { name: 'game', mode, key: Date.now() };
  }

  function finish(round: Round) {
    const previousBest = best(saved, round.mode, round.seconds);
    const before = saved;
    const waking = updateReviews(saved.review, round, dayKey(new Date(round.date)));
    update({ ...saved, rounds: [...saved.rounds, round], review: waking.reviews });
    screen = { name: 'result', round, previousBest, gained: gains(before, saved), waking };
    void keepData().catch(() => undefined);
  }

  // A new screen starts at the top, not where the last one was scrolled to.
  // (Only when the screen changes: confirming a word on the result replaces `screen` too.)
  const screenName = $derived(screen.name);
  $effect(() => {
    void screenName;
    window.scrollTo(0, 0);
  });

  // Night or day, as chosen (or as the device has it).
  $effect(() => applyTheme(saved.settings.theme ?? 'auto'));

  // The sky dawns with the wake level, and during a round and on its result with the points.
  $effect(() => {
    const inRound = screen.name === 'game' || screen.name === 'result' || screen.name === 'daily';
    setSky(skyLevel(wakefulness(saved.rounds)), inRound ? sky.boost : 0);
  });

  // The service worker cannot read localStorage: tell it what the reminder needs.
  $effect(() => {
    void shareReminderState(saved.settings.reminders ?? false, saved.rounds.at(-1)?.date).catch(() => undefined);
  });

  /** A word was confirmed (`add`) or retracted after a round: update the round and the own word list. */
  function changeRound(round: Round, word: string, add: boolean) {
    const next = setOwnWord(saved, word, add);
    update({ ...next, rounds: next.rounds.map((r) => (r.id === round.id ? round : r)) });
    if (screen.name === 'result') screen = { ...screen, round };
  }

  /** The player blocked or unblocked a word; `round` is the round without it, if it counted there. */
  function block(word: string, blocking: boolean, round?: Round) {
    let next = setBlockedWord(saved, word, blocking);
    if (round) next = { ...next, rounds: next.rounds.map((r) => (r.id === round.id ? round : r)) };
    update(next);
    if (round && screen.name === 'result') screen = { ...screen, round };
  }

  function report(entry: Report) {
    update({ ...saved, reports: [...(saved.reports ?? []), entry] });
  }

  /** Sends the noted reports; they are dropped once they are on their way. */
  async function send(): Promise<SendResult> {
    const result = await sendReports(saved.reports ?? []);
    if (result === 'opened' || result === 'shared' || result === 'copied') update({ ...saved, reports: [] });
    return result;
  }

  const blocked = $derived(blockedSet(saved));

  function setSeconds(seconds: number) {
    update({ ...saved, settings: { ...saved.settings, seconds } });
  }

  function home() {
    screen = { name: 'home' };
  }
</script>

{#if saveFailed}
  <p class="notice warn save-failed" role="alert" data-testid="save-failed">
    Speichern hat gerade nicht geklappt – der Speicher ist voll oder gesperrt. Sichere deinen Verlauf, damit nichts verloren
    geht.
    {#if screen.name !== 'data'}<button class="link" onclick={() => (screen = { name: 'data' })}>Jetzt sichern</button>{/if}
  </p>
{/if}

{#if screen.name === 'home'}
  <Home
    {saved}
    onPlay={play}
    onData={() => (screen = { name: 'data' })}
    onBadges={() => (screen = { name: 'badges' })}
    onAbout={() => (screen = { name: 'about', from: 'home' })}
    onPrivacy={() => (screen = { name: 'privacy', from: 'home' })}
    onDaily={() => {
      sky.boost = 0;
      screen = { name: 'daily' };
    }}
  />
{:else if screen.name === 'game'}
  {#key screen.key}
    {#if isSearchMode(screen.mode)}
      <SearchGame
        mode={screen.mode}
        seconds={saved.settings.seconds}
        ownWords={saved.ownWords ?? {}}
        {blocked}
        onFinish={finish}
        onCancel={home}
        onSeconds={setSeconds}
      />
    {:else if screen.mode === 'tongue'}
      <TongueGame
        seconds={saved.settings.seconds}
        {blocked}
        due={dueReviews(saved.review, 'tongue', dayKey())}
        rareShare={rareShare(saved.rounds)}
        onFinish={finish}
        onCancel={home}
        onSeconds={setSeconds}
      />
    {:else if screen.mode === 'equality' || screen.mode === 'kita'}
      <TongueGame
        theme={screen.mode}
        seconds={saved.settings.seconds}
        {blocked}
        due={dueReviews(saved.review, screen.mode, dayKey())}
        onFinish={finish}
        onCancel={home}
        onSeconds={setSeconds}
      />
    {:else}
      <ChainGame
        kids={screen.mode === 'kids'}
        talk={saved.settings.kidsTalk ?? true}
        onTalk={(kidsTalk) => update({ ...saved, settings: { ...saved.settings, kidsTalk } })}
        seconds={saved.settings.seconds}
        ownWords={saved.ownWords ?? {}}
        {blocked}
        onFinish={finish}
        onCancel={home}
        onSeconds={setSeconds}
      />
    {/if}
  {/key}
{:else if screen.name === 'result'}
  <Result
    round={screen.round}
    previousBest={screen.previousBest}
    gained={screen.gained}
    waking={screen.waking}
    {blocked}
    reports={saved.reports?.length ?? 0}
    onChange={changeRound}
    onBlock={block}
    onReport={report}
    onSend={send}
    onAgain={() => screen.name === 'result' && play(screen.round.mode)}
    onHome={home}
  />
{:else if screen.name === 'daily'}
  <DailyGame
    daily={saved.daily ?? {}}
    onChange={(key, state) => update({ ...saved, daily: { ...saved.daily, [key]: state } })}
    onClose={home}
  />
{:else if screen.name === 'about'}
  <About onBack={() => (screen = screen.name === 'about' && screen.from === 'data' ? { name: 'data' } : { name: 'home' })} />
{:else if screen.name === 'privacy'}
  <Privacy onBack={() => (screen = screen.name === 'privacy' && screen.from === 'data' ? { name: 'data' } : { name: 'home' })} />
{:else if screen.name === 'badges'}
  <Badges {saved} onBack={home} />
{:else}
  <Data {saved} onChange={update} onSend={send} onBack={home} onAbout={() => (screen = { name: 'about', from: 'data' })}
    onPrivacy={() => (screen = { name: 'privacy', from: 'data' })}
  />
{/if}

<style>
  .save-failed {
    margin: 0 0 14px;
  }
</style>
