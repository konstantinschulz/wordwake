<script lang="ts">
  import { MODES } from '../lib/modes';
  import { exportFile, importFile, score, setOwnWord, type SavedState } from '../lib/storage';

  interface Props {
    saved: SavedState;
    onChange: (state: SavedState) => void;
    onBack: () => void;
  }
  let { saved, onChange, onBack }: Props = $props();

  let message = $state('');
  let fileInput: HTMLInputElement;

  const recent = $derived(saved.rounds.slice(-30).reverse());
  const ownWords = $derived(Object.values(saved.ownWords ?? {}).sort((a, b) => a.localeCompare(b, 'de')));
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const dateFormat = new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  async function backup() {
    const file = exportFile(saved);
    // iOS: the share sheet offers "Save to Files"; elsewhere fall back to a download.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Wordwake-Sicherung' });
        message = 'Sicherung erstellt.';
      } catch (e) {
        if ((e as Error).name !== 'AbortError') message = 'Teilen hat nicht geklappt.';
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = `Gespeichert als ${file.name}.`;
  }

  async function restore(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const { state, added } = await importFile(file, saved);
      onChange(state);
      message = added === 1 ? '1 Runde wiederhergestellt.' : `${added} Runden wiederhergestellt.`;
    } catch (e) {
      message = (e as Error).message || 'Die Datei konnte nicht gelesen werden.';
    }
    fileInput.value = '';
  }
</script>

<main>
  <div class="top">
    <button class="link" onclick={onBack}>‹ Zurück</button>
  </div>

  {#if !standalone}
    <section class="card install">
      <h2>Auf den Home-Bildschirm</h2>
      <p>
        Auf dem iPhone in Safari auf <strong>Teilen</strong> tippen und <strong>Zum Home-Bildschirm</strong> wählen.
        Dann startet Wordwake wie eine App, im Vollbild und auch offline.
      </p>
    </section>
  {/if}

  <section>
    <h2>Sicherung</h2>
    <p class="muted">
      Dein Verlauf liegt nur auf diesem Gerät. iOS kann ihn bei Speichermangel löschen. Eine Sicherung ab und zu schützt davor
      und nimmt den Verlauf auf ein anderes Gerät mit.
    </p>
    <div class="row">
      <button class="btn ghost" onclick={backup} disabled={saved.rounds.length === 0}>Sichern</button>
      <button class="btn ghost" onclick={() => fileInput.click()}>Wiederherstellen</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={restore} />
    </div>
    {#if message}<p class="message" role="status">{message}</p>{/if}
  </section>

  <section>
    <h2>Eigene Wörter</h2>
    {#if ownWords.length === 0}
      <p class="muted">
        Noch keine. Kennt das Wörterbuch ein Wort nicht, kannst du es nach der Runde bestätigen. Dann zählt es auch in allen
        künftigen Runden.
      </p>
    {:else}
      <p class="muted">Diese Wörter hast du bestätigt. Sie zählen in jeder Runde 1 Punkt.</p>
      <ul class="chips">
        {#each ownWords as word (word)}
          <li class="chip">
            {word}
            <button class="remove" aria-label="{word} entfernen" onclick={() => onChange(setOwnWord(saved, word, false))}
              >✕</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section>
    <h2>Verlauf</h2>
    {#if recent.length === 0}
      <p class="muted">Noch keine Runden gespielt.</p>
    {:else}
      <ol class="history">
        {#each recent as r (r.id)}
          <li>
            <span class="when muted">{dateFormat.format(new Date(r.date))}</span>
            <span class="what">
              {MODES[r.mode].title}
              {#if MODES[r.mode].display(r.prompt)}
                <span class="muted">· {MODES[r.mode].display(r.prompt)}</span>
              {/if}
            </span>
            <span class="pts">{score(r)}</span>
          </li>
        {/each}
      </ol>
    {/if}
  </section>

  <section class="about muted">
    <h2>Über Wordwake</h2>
    <p>
      Punkte: alltägliche Wörter 1, geläufige 2, seltene 3. Zusammengesetzte Wörter, die das Wörterbuch nicht kennt,
      zählen 2, selbst bestätigte Wörter 1. Bei der Zungenspitze gibt es mehr Punkte, je weniger Buchstaben zu sehen
      waren.
    </p>
    <p>
      Wörterbuch: <a href="https://github.com/enz/german-wordlist">german-wordlist</a> (CC0). Worthäufigkeiten:
      <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a> von Hermit Dave, auf Grundlage von OpenSubtitles
      (CC BY-SA 4.0). Die daraus erzeugten Wortdateien stehen unter CC BY-SA 4.0.
    </p>
  </section>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: 26px;
    padding-bottom: 24px;
  }

  h2 {
    font-size: 1.3rem;
    margin-bottom: 8px;
  }

  p {
    line-height: 1.45;
    margin: 0 0 8px;
  }

  .install {
    padding: 16px 18px;
  }

  .row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  .message {
    margin-top: 10px;
    color: var(--ok);
  }

  .remove {
    font-size: 0.7rem;
    color: var(--mist);
    padding: 0 0 0 4px;
  }

  .history {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .history li {
    display: grid;
    grid-template-columns: 7em 1fr auto;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    align-items: baseline;
  }

  .when {
    font-size: 0.85rem;
  }

  .what {
    font-weight: 600;
  }

  .pts {
    font-family: var(--serif);
    font-weight: 700;
    color: var(--sun);
    font-variant-numeric: lining-nums tabular-nums;
  }

  .about {
    font-size: 0.88rem;
  }

  .about a {
    color: var(--mist);
  }
</style>
