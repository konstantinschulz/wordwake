<script lang="ts">
  import Home from './screens/Home.svelte';
  import SearchGame from './screens/SearchGame.svelte';
  import TongueGame from './screens/TongueGame.svelte';
  import ChainGame from './screens/ChainGame.svelte';
  import Result from './screens/Result.svelte';
  import Data from './screens/Data.svelte';
  import { load, save, best, setOwnWord, type Round, type SavedState } from './lib/storage';
  import { isSearchMode, type ModeId } from './lib/modes';

  type Screen =
    | { name: 'home' }
    | { name: 'game'; mode: ModeId; key: number }
    | { name: 'result'; round: Round; previousBest: number }
    | { name: 'data' };

  let saved: SavedState = $state(load());
  let screen: Screen = $state({ name: 'home' });

  function update(next: SavedState) {
    saved = next;
    save(next);
  }

  function play(mode: ModeId) {
    screen = { name: 'game', mode, key: Date.now() };
  }

  function finish(round: Round) {
    const previousBest = best(saved, round.mode, round.seconds);
    update({ ...saved, rounds: [...saved.rounds, round] });
    screen = { name: 'result', round, previousBest };
  }

  /** A word was confirmed (`add`) or retracted after a round: update the round and the own word list. */
  function changeRound(round: Round, word: string, add: boolean) {
    const next = setOwnWord(saved, word, add);
    update({ ...next, rounds: next.rounds.map((r) => (r.id === round.id ? round : r)) });
    if (screen.name === 'result') screen = { ...screen, round };
  }

  function home() {
    screen = { name: 'home' };
  }
</script>

{#if screen.name === 'home'}
  <Home
    {saved}
    onPlay={play}
    onSeconds={(seconds) => update({ ...saved, settings: { ...saved.settings, seconds } })}
    onData={() => (screen = { name: 'data' })}
  />
{:else if screen.name === 'game'}
  {#key screen.key}
    {#if isSearchMode(screen.mode)}
      <SearchGame
        mode={screen.mode}
        seconds={saved.settings.seconds}
        ownWords={saved.ownWords ?? {}}
        onFinish={finish}
        onCancel={home}
      />
    {:else if screen.mode === 'tongue'}
      <TongueGame seconds={saved.settings.seconds} onFinish={finish} onCancel={home} />
    {:else}
      <ChainGame
        seconds={saved.settings.seconds}
        ownWords={saved.ownWords ?? {}}
        onFinish={finish}
        onCancel={home}
      />
    {/if}
  {/key}
{:else if screen.name === 'result'}
  <Result
    round={screen.round}
    previousBest={screen.previousBest}
    onChange={changeRound}
    onAgain={() => screen.name === 'result' && play(screen.round.mode)}
    onHome={home}
  />
{:else}
  <Data {saved} onChange={update} onBack={home} />
{/if}
