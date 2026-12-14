<!--
  A row of options of which one is chosen: Zeit pro Runde, Tag/Nacht.
-->
<script lang="ts" generics="T extends string | number">
  interface Props {
    /** The caption above the row. */
    label: string;
    options: { id: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
  }
  let { label, options, value, onChange }: Props = $props();
</script>

<fieldset class="segmented">
  <legend class="eyebrow">{label}</legend>
  <div class="segments" style:--n={options.length}>
    {#each options as option (option.id)}
      <button class:active={option.id === value} aria-pressed={option.id === value} onclick={() => onChange(option.id)}>
        {option.label}
      </button>
    {/each}
  </div>
</fieldset>

<style>
  .segmented {
    border: 0;
    margin: 0;
    padding: 0;
  }

  legend {
    margin-bottom: 8px;
    padding: 0;
  }

  .segments {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    padding: 4px;
    gap: 4px;
    border-radius: 999px;
    background: var(--faint);
    border: 1px solid var(--line);
  }

  button {
    min-height: 40px;
    padding: 0 6px;
    border-radius: 999px;
    font-weight: 600;
    color: var(--mist);
    font-variant-numeric: lining-nums tabular-nums;
    transition:
      background var(--quick) ease,
      color var(--quick) ease;
  }

  button.active {
    background: var(--selected);
    color: var(--on-selected);
  }
</style>
