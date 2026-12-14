<script lang="ts">
  import ModeIcon from '../components/ModeIcon.svelte';
  import { GROUP_TITLES, MODES, type ModeGroup, type ModeId } from '../lib/modes';
  import { BADGES, earnedBadges, wakefulness } from '../lib/progress';
  import { best, streak, type SavedState } from '../lib/storage';

  interface Props {
    saved: SavedState;
    onPlay: (mode: ModeId) => void;
    onData: () => void;
    onBadges: () => void;
  }
  let { saved, onPlay, onData, onBadges }: Props = $props();

  const days = $derived(streak(saved));
  const wake = $derived(wakefulness(saved.rounds));
  const badges = $derived(earnedBadges(saved).length);
  const seconds = $derived(saved.settings.seconds);
  const groups = (Object.keys(GROUP_TITLES) as ModeGroup[]).map((group) => ({
    group,
    modes: Object.values(MODES).filter((m) => m.group === group),
  }));
</script>

<main>
  <header>
    <h1>Wordwake</h1>
    <p class="muted">Schnelle Wortspiele, die vergessene Wörter wieder wecken.</p>
  </header>

  {#if saved.rounds.length > 0}
    <!-- Progress beyond the single round: how awake, streak, badges. Opens the badges. -->
    <button class="progress card" data-testid="progress" onclick={onBadges}>
      <span class="wake">
        <span class="wake-emoji" aria-hidden="true">{wake.level.emoji}</span>
        <span>
          <strong>{wake.level.title}</strong>
          <span class="muted">{wake.words} {wake.words === 1 ? 'Wort' : 'Wörter'} geweckt</span>
        </span>
      </span>
      {#if wake.next}
        <span class="bar" aria-hidden="true"><span style:width="{Math.round(wake.progress * 100)}%"></span></span>
        <span class="muted small">Noch {wake.next.from - wake.words} bis {wake.next.emoji} {wake.next.title}</span>
      {/if}
      <span class="stats">
        <span><strong>{days}</strong> <span class="muted">{days === 1 ? 'Tag' : 'Tage'} in Folge</span></span>
        <span><strong>{saved.rounds.length}</strong> <span class="muted">{saved.rounds.length === 1 ? 'Runde' : 'Runden'}</span></span>
        <span><strong>{badges}</strong> <span class="muted">/ {BADGES.length} Abzeichen ›</span></span>
      </span>
    </button>
  {/if}

  {#each groups as { group, modes } (group)}
    <section class="modes" aria-label={GROUP_TITLES[group]}>
      <h2 class="eyebrow">{GROUP_TITLES[group]}</h2>
      {#each modes as mode (mode.id)}
        {@const record = mode.group === 'together' ? 0 : best(saved, mode.id, seconds)}
        <button class="mode card" onclick={() => onPlay(mode.id)}>
          <ModeIcon mode={mode.id} />
          <span class="text">
            <span class="title">{mode.title}</span>
            <span class="muted">{mode.blurb}</span>
            {#if record > 0}<span class="record">Rekord ({seconds} s): {record} Punkte</span>{/if}
          </span>
          <span class="go" aria-hidden="true">›</span>
        </button>
      {/each}
    </section>
  {/each}

  <footer>
    <button class="link" onclick={onData}>Verlauf, Sicherung &amp; Info</button>
  </footer>
</main>

<style>
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  header {
    padding-top: 28px;
  }

  h1 {
    font-size: 2.6rem;
  }

  header p {
    margin: 6px 0 0;
    font-size: 1.05rem;
    line-height: 1.4;
  }

  .progress {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 18px;
    text-align: left;
  }

  .wake {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .wake > span:last-child {
    display: flex;
    flex-direction: column;
  }

  .wake strong {
    font-size: 1.1rem;
  }

  .wake-emoji {
    font-size: 2.2rem;
    line-height: 1;
  }

  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--sun);
  }

  .small {
    font-size: 0.85rem;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    column-gap: 20px;
    row-gap: 4px;
  }

  .stats strong {
    font-family: var(--serif);
    font-size: 1.4rem;
    color: var(--sun);
  }

  .modes {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .modes h2 {
    margin: 6px 0 2px;
  }

  .mode {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 14px;
    text-align: left;
    transition:
      transform var(--quick) ease,
      background var(--quick) ease;
  }

  .mode:active {
    transform: scale(0.985);
    background: rgba(251, 244, 234, 0.13);
  }

  @media (hover: hover) {
    .mode:hover {
      background: rgba(251, 244, 234, 0.11);
    }
  }

  .text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    font-weight: 700;
    font-size: 1.08rem;
  }

  .text .muted {
    font-size: 0.9rem;
    line-height: 1.3;
  }

  .record {
    font-size: 0.82rem;
    color: var(--sun);
  }

  .go {
    font-size: 1.7rem;
    color: var(--mist);
    line-height: 1;
  }

  footer {
    margin-top: auto;
    text-align: center;
  }
</style>
