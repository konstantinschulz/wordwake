<script lang="ts">
  import { DIRECT, reportText, SEND_NOTICES, type SendResult } from '../lib/feedback';
  import type { Notice } from '../lib/notice';
  import { MODES } from '../lib/modes';
  import { disableReminders, enableReminders, PUSH_CONFIGURED, remindersSupported } from '../lib/notify';
  import { REMINDER_DAYS } from '../lib/reminder.js';
  import Segmented from '../components/Segmented.svelte';
  import { THEME_CHOICES } from '../lib/theme';
  import {
    exportFile,
    STORAGE_LIMIT,
    STORAGE_WARN,
    storedSize,
    importFile,
    REPORT_REASONS,
    score,
    setBlockedWord,
    setOwnWord,
    type SavedState,
  } from '../lib/storage';

  interface Props {
    saved: SavedState;
    onChange: (state: SavedState) => void;
    onSend: () => Promise<SendResult>;
    onBack: () => void;
    /** Opens "Was steckt dahinter?". */
    onAbout: () => void;
    /** Opens Datenschutz (and Impressum). */
    onPrivacy: () => void;
  }
  let { saved, onChange, onSend, onBack, onAbout, onPrivacy }: Props = $props();

  const blockedWords = $derived(Object.values(saved.blockedWords ?? {}).sort((a, b) => a.localeCompare(b, 'de')));
  const reports = $derived(saved.reports ?? []);
  let reportMessage = $state<Notice | null>(null);

  async function send() {
    const result = await onSend();
    reportMessage = SEND_NOTICES[result];
  }

  let message = $state<Notice | null>(null);
  let fileInput: HTMLInputElement;

  // The gentle reminder: where the browser can do it, or through the optional push server.
  let canRemind = $state<boolean | null>(null);
  let reminderMessage = $state<Notice | null>(null);
  void remindersSupported().then((ok) => (canRemind = ok));
  const reminders = $derived(saved.settings.reminders ?? false);

  async function toggleReminders() {
    if (reminders) {
      await disableReminders();
      onChange({ ...saved, settings: { ...saved.settings, reminders: false } });
      reminderMessage = { text: 'Erinnerung ist aus.', tone: 'info' };
      return;
    }
    const result = await enableReminders(saved.rounds.at(-1)?.date);
    if (result === 'on') onChange({ ...saved, settings: { ...saved.settings, reminders: true } });
    reminderMessage =
      result === 'on'
        ? { text: 'Erinnerung ist an. Bis bald – oder bis zum Witz.', tone: 'good' }
        : {
            text: {
              denied: 'Ohne Erlaubnis für Mitteilungen geht es nicht. Du kannst sie in den Einstellungen des Browsers erteilen.',
              install: 'Das klappt nur, wenn Wordwake auf dem Home-Bildschirm installiert ist.',
              unsupported: 'Dieser Browser kann leider nicht erinnern.',
              failed: 'Der Erinnerungsdienst ist gerade nicht erreichbar. Versuch es später noch einmal.',
            }[result],
            tone: 'warn',
          };
  }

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
        message = { text: 'Sicherung erstellt.', tone: 'good' };
      } catch (e) {
        if ((e as Error).name !== 'AbortError') message = { text: 'Teilen hat nicht geklappt.', tone: 'warn' };
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = { text: `Gespeichert als ${file.name}.`, tone: 'good' };
  }

  async function restore(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const { state, added } = await importFile(file, saved);
      onChange(state);
      message = { text: added === 1 ? '1 Runde wiederhergestellt.' : `${added} Runden wiederhergestellt.`, tone: 'good' };
    } catch (e) {
      message = { text: (e as Error).message || 'Die Datei konnte nicht gelesen werden.', tone: 'warn' };
    }
    fileInput.value = '';
  }
  const size = $derived(storedSize(saved));
  const formatSize = (chars: number) =>
    chars >= 1_000_000
      ? `${(chars / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`
      : `${Math.max(1, Math.round(chars / 1000))} KB`;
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
    <h2>Darstellung</h2>
    <Segmented
      label="Farben"
      options={THEME_CHOICES}
      value={saved.settings.theme ?? 'auto'}
      onChange={(theme) => onChange({ ...saved, settings: { ...saved.settings, theme } })}
    />
  </section>

  <section>
    <h2>Erinnerung</h2>
    {#if canRemind}
      <p class="muted">
        Hast du {REMINDER_DAYS} Tage nicht gespielt, meldet sich Wordwake einmal mit einem kleinen Witz oder einer
        Wortkuriosität. Danach ist Ruhe, bis du wieder gespielt hast. Ausgeschaltet bleibt alles still.
      </p>
      {#if PUSH_CONFIGURED}
        <p class="muted" data-testid="push-privacy">
          Wo der Browser das nicht selbst kann (zum Beispiel auf dem iPhone), hilft ein kleiner Erinnerungsdienst. Er
          kennt nur die Push-Adresse dieses Geräts und das Datum deiner letzten Runde, keine Wörter, keinen Namen.
          Beim Ausschalten vergisst er beides.
        </p>
      {/if}
      <div class="row">
        <button class="btn ghost" aria-pressed={reminders} onclick={toggleReminders}>
          {reminders ? 'Erinnerung ausschalten' : 'Erinnerung einschalten'}
        </button>
      </div>
    {:else if canRemind === false}
      <p class="muted">
        {#if PUSH_CONFIGURED}
          Hier kann Wordwake leider nicht erinnern. Auf iPhone und iPad klappt es, wenn du Wordwake über „Teilen“ →
          „Zum Home-Bildschirm“ installierst und von dort öffnest (ab iOS 16.4).
        {:else}
          Eine Erinnerung nach einer Spielpause kann dieser Browser nicht verschicken (zum Beispiel Safari auf dem
          iPhone). In Chrome auf Android geht es, wenn Wordwake auf dem Home-Bildschirm installiert ist.
        {/if}
      </p>
    {/if}
    {#if reminderMessage}<p class="notice {reminderMessage.tone}" role="status">{reminderMessage.text}</p>{/if}
  </section>

  <section>
    <h2>Sicherung</h2>
    <p class="muted">
      Dein Verlauf liegt nur auf diesem Gerät. iOS kann ihn bei Speichermangel löschen. Eine Sicherung ab und zu schützt davor
      und nimmt den Verlauf auf ein anderes Gerät mit.
    </p>
    <p class="muted small" data-testid="storage-size">
      Belegt: {formatSize(size)} von etwa {formatSize(STORAGE_LIMIT)}.
      {#if size > STORAGE_LIMIT * STORAGE_WARN}
        <span class="notice warn">Der Speicher wird knapp. Bitte sichere deinen Verlauf.</span>
      {/if}
    </p>
    <div class="row">
      <button class="btn ghost" onclick={backup} disabled={saved.rounds.length === 0}>Sichern</button>
      <button class="btn ghost" onclick={() => fileInput.click()}>Wiederherstellen</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={restore} />
    </div>
    {#if message}<p class="notice {message.tone}" role="status">{message.text}</p>{/if}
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
    <h2>Gesperrte Wörter</h2>
    {#if blockedWords.length === 0}
      <p class="muted">
        Noch keine. Zeigt oder akzeptiert die App ein Wort, das für dich nicht gelten soll, tippe es nach der Runde an und
        wähle „Soll ab jetzt nicht mehr gelten“.
      </p>
    {:else}
      <p class="muted">Diese Wörter zählen für dich nicht und werden dir nicht vorgeschlagen.</p>
      <ul class="chips">
        {#each blockedWords as word (word)}
          <li class="chip">
            {word}
            <button
              class="remove"
              aria-label="{word} wieder zählen lassen"
              onclick={() => onChange(setBlockedWord(saved, word, false))}>✕</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section>
    <h2>Meldungen</h2>
    {#if reports.length === 0}
      <p class="muted">
        Sollte ein Wort für alle anders behandelt werden, etwa weil es gar kein Wort ist oder eine Kette falsch weitergeht,
        tippe es nach der Runde an und wähle „Melden“. Gesammelte Meldungen schickst du hier gebündelt ab.
      </p>
    {:else}
      <ul class="reports">
        {#each reports as r (r.date + r.word)}
          <li><strong>{r.word}</strong> · {REPORT_REASONS[r.reason]} <span class="muted">({r.context})</span>{r.note ? ` – ${r.note}` : ''}</li>
        {/each}
      </ul>
      <div class="row">
        <button class="btn ghost" onclick={send}>{DIRECT ? 'Senden' : 'Teilen'}</button>
        <button class="btn ghost" onclick={() => onChange({ ...saved, reports: [] })}>Verwerfen</button>
      </div>
      {#if !DIRECT}
        <p class="muted small">Teilen öffnet z. B. Mail oder Messenger mit dem Text: {reportText(reports).split('\n')[0]}</p>
      {/if}
    {/if}
    {#if reportMessage}<p class="notice {reportMessage.tone}" role="status">{reportMessage.text}</p>{/if}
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
    {#if saved.unreadRounds?.length}
      <p class="muted small" data-testid="unread-rounds">
        {saved.unreadRounds.length === 1 ? 'Eine Runde' : `${saved.unreadRounds.length} Runden`} aus einer anderen Version
        der App {saved.unreadRounds.length === 1 ? 'kann' : 'können'} diese Version nicht anzeigen. Sie
        {saved.unreadRounds.length === 1 ? 'bleibt' : 'bleiben'} gespeichert und in der Sicherung.
      </p>
    {/if}
  </section>

  <section class="about muted">
    <h2>Über Wordwake</h2>
    <p><button class="link" onclick={onAbout}>Was steckt dahinter? Forschung und Grenzen ›</button></p>
    <p><button class="link" onclick={onPrivacy}>Datenschutz &amp; Impressum ›</button></p>
    <p>
      Punkte: alltägliche Wörter 1, geläufige 2, seltene 3. Zusammengesetzte Wörter, die das Wörterbuch nicht kennt,
      zählen 2, selbst bestätigte Wörter 1. Bei der Zungenspitze gibt es mehr Punkte, je weniger Buchstaben zu sehen
      waren.
    </p>
    <p>
      Wörterbuch: <a href="https://github.com/enz/german-wordlist">german-wordlist</a> (CC0). Worthäufigkeiten:
      <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a> von Hermit Dave, auf Grundlage von OpenSubtitles
      (CC BY-SA 4.0). Aufbau zusammengesetzter Wörter und Bedeutungen seltener Wörter:
      <a href="https://de.wiktionary.org/">Wiktionary</a> (CC BY-SA 4.0). Die daraus erzeugten Wortdateien stehen unter CC BY-SA 4.0.
    </p>
    <p class="version" data-testid="version">
      Version {__APP_VERSION__}{#if __APP_COMMIT__}<span> · {__APP_COMMIT__}</span>{/if}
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

  .remove {
    font-size: 0.7rem;
    color: var(--mist);
    padding: 0 0 0 4px;
  }

  .version {
    font-size: 0.85rem;
    font-variant-numeric: lining-nums tabular-nums;
  }

  .reports {
    margin: 0 0 8px;
    padding-left: 1.1em;
    line-height: 1.45;
  }

  .small {
    font-size: 0.85rem;
  }

  .history {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .history li {
    display: grid;
    grid-template-columns: 7em minmax(0, 1fr) auto;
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
    color: var(--sun-text);
    font-variant-numeric: lining-nums tabular-nums;
  }

  .about {
    font-size: 0.88rem;
  }

  .about a {
    color: var(--mist);
  }
</style>
