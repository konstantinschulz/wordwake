<!--
  The word being looked for, as tiles: the letters shown so far turn over,
  the others stay empty. Zungenspitze and Tagesrätsel.
-->
<script lang="ts">
  interface Props {
    word: string;
    /** Positions shown. */
    shown: Set<number>;
  }
  let { word, shown }: Props = $props();

  const letters = $derived([...word.toUpperCase()]);
  // For screen readers: the pattern, as one image: "S, Lücke, R, Lücke …".
  const label = $derived(
    `Gesuchtes Wort, ${letters.length} Buchstaben: ${letters.map((l, i) => (shown.has(i) ? l : 'Lücke')).join(', ')}`,
  );
</script>

<div class="tiles" style:--n={letters.length} role="img" aria-label={label}>
  {#each letters as letter, i (i)}
    <span class="tile" class:open={shown.has(i)}>{shown.has(i) ? letter : ''}</span>
  {/each}
</div>

<style>
  .tiles {
    display: flex;
    justify-content: center;
    gap: 4px;
    min-height: 46px;
    align-items: center;
  }

  .tile {
    flex: 0 1 38px;
    min-width: 0;
    height: 46px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    border-bottom: 3px solid var(--mist);
    background: var(--faint);
    font-family: var(--serif);
    font-weight: 700;
    /* Shrinks for long words so all tiles fit next to each other. */
    font-size: min(1.6rem, calc((100vw - 40px) / var(--n) * 0.62));
  }

  /* A revealed letter turns over like a card. */
  .tile.open {
    border-bottom-color: var(--sun-text);
    animation: flip var(--gentle) var(--ease-out);
  }

  @keyframes flip {
    from {
      transform: perspective(200px) rotateX(-90deg);
      opacity: 0.3;
    }
  }
</style>
