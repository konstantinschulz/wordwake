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
  import { ScreenHistory } from './lib/screen-history';

  type Screen =
    | { name: 'home' }
    | { name: 'game'; mode: ModeId; key: number }
    | { name: 'result'; round: Round; previousBest: number; gained: Gains; waking: ReviewUpdate }
    | { name: 'data' }
    | { name: 'badges' }
    | { name: 'daily' }
    | { name: 'about' }
    | { name: 'privacy' };

  const loaded = load();
  let saved: SavedState = $state(loaded.state);
  let screen: Screen = $state({ name: 'home' });

  // Screens are browser history entries: the phone's back button goes back through them.
  const nav = new ScreenHistory<Screen>({ name: 'home' }, (next) => (screen = next));

  // Saving failed (storage full or blocked): a notice on every screen until it works again.
  let saveFailed = $state(false);
  // A newer version of the app saved here: this one shows what it can, but saves nothing over it.
  let newerData = $state(loaded.newer);

  function update(next: SavedState) {
    saved = next;
    const result = save(next);
    saveFailed = result === 'failed';
    newerData = result === 'newer';
  }

  function play(mode: ModeId) {
    sky.boost = 0;
    const game: Screen = { name: 'game', mode, key: Date.now() };
    // Again after a result: the new round takes the result's place.
    if (screen.name === 'result') nav.replace(game);
    else nav.open(game);
  }

  function finish(round: Round) {
    // Only from the round on screen: a cancelled round that ends late (async) must not show up on the start.
    if (screen.name !== 'game') return;
    const previousBest = best(saved, round.mode, round.seconds);
    const before = saved;
    const waking = updateReviews(saved.review, round, dayKey(new Date(round.date)));
    update({ ...saved, rounds: [...saved.rounds, round], review: waking.reviews });
    nav.replace({ name: 'result', round, previousBest, gained: gains(before, saved), waking });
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
    if (screen.name === 'result') nav.replace({ ...screen, round });
  }

  /** The player blocked or unblocked a word; `round` is the round without it, if it counted there. */
  function block(word: string, blocking: boolean, round?: Round) {
    let next = setBlockedWord(saved, word, blocking);
    if (round) next = { ...next, rounds: next.rounds.map((r) => (r.id === round.id ? round : r)) };
    update(next);
    if (round && screen.name === 'result') nav.replace({ ...screen, round });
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

  /** Back to the start, past every screen opened since (as far back as the back button would go). */
  function home() {
    nav.home();
  }

  const back = () => nav.back();
</script>

{#if newerData}
  <p class="notice warn newer-data" role="alert" data-testid="newer-data">
    Deine Daten stammen aus einer neueren Version von Wordwake. Diese Version zeigt sie an, speichert aber nichts darüber,
    damit nichts verloren geht. Schließe die App und öffne sie neu, um die neue Version zu laden.
  </p>
{:else if saveFailed}
  <p class="notice warn save-failed" role="alert" data-testid="save-failed">
    Speichern hat gerade nicht geklappt – der Speicher ist voll oder gesperrt. Sichere deinen Verlauf, damit nichts verloren
    geht.
    {#if screen.name !== 'data'}<button class="link" onclick={() => nav.open({ name: 'data' })}>Jetzt sichern</button>{/if}
  </p>
{/if}

{#if screen.name === 'home'}
  <Home
    {saved}
    onPlay={play}
    onData={() => nav.open({ name: 'data' })}
    onBadges={() => nav.open({ name: 'badges' })}
    onAbout={() => nav.open({ name: 'about' })}
    onPrivacy={() => nav.open({ name: 'privacy' })}
    onDaily={() => {
      sky.boost = 0;
      nav.open({ name: 'daily' });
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
  <About onBack={back} />
{:else if screen.name === 'privacy'}
  <Privacy onBack={back} />
{:else if screen.name === 'badges'}
  <Badges {saved} onBack={back} />
{:else}
  <Data {saved} onChange={update} onSend={send} onBack={back} onAbout={() => nav.open({ name: 'about' })}
    onPrivacy={() => nav.open({ name: 'privacy' })}
  />
{/if}

<style>
  .save-failed,
  .newer-data {
    margin: 0 0 14px;
  }
</style>
