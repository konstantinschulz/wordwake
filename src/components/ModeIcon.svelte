<!--
  The symbol of a game on its tile. The letter games show letters (they are
  the game); the others a line drawing in the same weight and colour, so no
  emoji or font decides how they look.
-->
<script lang="ts">
  import { MODES, type ModeId } from '../lib/modes';

  let { mode }: { mode: ModeId } = $props();
</script>

<span class="icon mode-icon" aria-hidden="true">
  {#if mode === 'chain'}
    <!-- Two links of a chain. -->
    <svg viewBox="0 0 32 32">
      <rect x="3" y="10" width="16" height="12" rx="6" />
      <rect x="13" y="10" width="16" height="12" rx="6" />
    </svg>
  {:else if mode === 'equality'}
    <!-- Scales in balance. -->
    <svg viewBox="0 0 32 32">
      <path d="M16 5v22M10 27h12M6 9h20" />
      <path d="M6 9l-4 9h8zM26 9l-4 9h8z" />
      <path d="M2 18a4 2.5 0 0 0 8 0M22 18a4 2.5 0 0 0 8 0" />
    </svg>
  {:else if mode === 'kids'}
    <!-- A grown-up and a child, side by side. -->
    <svg viewBox="0 0 32 32">
      <circle cx="11" cy="8" r="3.5" />
      <path d="M4.5 28v-6a6.5 6.5 0 0 1 13 0v6" />
      <circle cx="23.5" cy="14" r="2.8" />
      <path d="M18.5 28v-3.5a5 5 0 0 1 10 0V28" />
    </svg>
  {:else}
    <span class="letters" class:long={MODES[mode].glyph.length > 2}>{MODES[mode].glyph}</span>
  {/if}
</span>

<style>
  .icon {
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 13px;
    display: grid;
    place-items: center;
    color: var(--on-accent);
    background: linear-gradient(160deg, var(--sun), var(--dawn));
  }

  .letters {
    font-family: var(--serif);
    font-weight: 700;
    font-size: 1.3rem;
  }

  .letters.long {
    font-size: 1.05rem;
  }

  svg {
    width: 30px;
    height: 30px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
