<!--
  Datenschutz (and Impressum, if VITE_IMPRINT is set): what stays on the
  device, and what goes where. Only what the build actually does: the
  reminder service and the report target are named only when configured.
  Not legal advice: the README says so.
-->
<script lang="ts">
  import { TARGET_NAME } from '../lib/feedback';
  import { PUSH_CONFIGURED } from '../lib/notify';

  interface Props {
    onBack: () => void;
  }
  let { onBack }: Props = $props();

  // Line breaks as typed, or as "\n" (handy in .env.local).
  const IMPRINT = (import.meta.env.VITE_IMPRINT ?? '').replaceAll('\\n', '\n').trim();
</script>

<main>
  <div class="top">
    <button class="link" onclick={onBack}>‹ Zurück</button>
  </div>

  <h1>Datenschutz</h1>
  <p class="lead">
    Kurz gesagt: Wordwake hat kein Konto, keine Werbung, kein Tracking und keine Cookies. Was du spielst, bleibt auf
    deinem Gerät.
  </p>

  <section>
    <h2>Was auf deinem Gerät bleibt</h2>
    <p>
      Deine Runden, Rekorde, Einstellungen, eigene und gesperrte Wörter, vorgemerkte Meldungen, das Tagesrätsel und die
      Wörter, die wiederkommen, speichert die App nur im Browser dieses Geräts (localStorage). Niemand sonst sieht sie.
      Eine Sicherung ist eine Datei, die du selbst ablegst. Löschen kannst du alles, indem du die Website-Daten im
      Browser löschst oder die App entfernst.
    </p>
  </section>

  <section>
    <h2>Beim Aufrufen der App</h2>
    <p>
      Die App liegt bei GitHub Pages (GitHub, Inc.). Wie jeder Webserver erfährt GitHub dabei deine IP-Adresse und
      technische Angaben wie den Browser, und speichert sie nach eigenen Angaben aus Sicherheitsgründen. Wordwake selbst
      sieht diese Daten nicht. Rechtsgrundlage ist das berechtigte Interesse, die App sicher auszuliefern (Art. 6 Abs. 1
      lit. f DSGVO). Mehr dazu in der
      <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"
        >Datenschutzerklärung von GitHub</a
      >. Schrift und Wortlisten kommen vom selben Server, nicht von Dritten.
    </p>
  </section>

  {#if PUSH_CONFIGURED}
    <section data-testid="privacy-push">
      <h2>Erinnerung</h2>
      <p>
        Die Erinnerung ist aus, bis du sie selbst einschaltest (Einwilligung, Art. 6 Abs. 1 lit. a DSGVO). Wo der
        Browser es kann, prüft die App ohne Server, ob eine Erinnerung fällig ist. Auf iPhone, iPad und in Firefox
        braucht es dafür einen kleinen Erinnerungsdienst bei Cloudflare. Er kennt nur die Push-Adresse deines Geräts und
        das Datum deiner letzten Runde, keine Wörter, keine Punkte. Die Mitteilung selbst stellt der Push-Dienst deines
        Browsers zu (Apple, Google oder Mozilla). Schaltest du die Erinnerung aus, löscht der Dienst dein Gerät sofort.
        Siehe auch die <a href="https://www.cloudflare.com/privacypolicy/">Datenschutzerklärung von Cloudflare</a>.
      </p>
    </section>
  {/if}

  <section>
    <h2>Meldungen</h2>
    <p>
      Meldest du ein Wort, bleibt die Meldung zuerst auf dem Gerät. Erst wenn du sie abschickst, gehen Wort, Grund,
      Zusammenhang, deine Anmerkung und die App-Version weiter,
      {#if TARGET_NAME === 'E-Mail'}
        als E-Mail aus deinem Mailprogramm.
      {:else if TARGET_NAME}
        über ein Formular bei {TARGET_NAME}, das sich in deinem Browser öffnet. Dort gelten die Regeln dieses Anbieters.
      {:else}
        über das Teilen-Menü deines Geräts, an wen du willst.
      {/if}
      Mit deinem Namen oder Konto ist das nicht verbunden, solange du ihn nicht selbst hineinschreibst.
    </p>
  </section>

  <section>
    <h2>Teilen</h2>
    <p>
      Das Ergebnis des Tagesrätsels teilst du über das Teilen-Menü oder die Zwischenablage. Die App schickt dabei selbst
      nichts weg.
    </p>
  </section>

  <section>
    <h2>Deine Rechte</h2>
    <p>
      Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung, auf Widerspruch und auf
      Beschwerde bei einer Datenschutz-Aufsichtsbehörde. Da fast alles auf deinem Gerät liegt, kannst du das meiste
      selbst erledigen.{#if IMPRINT} Für alles andere erreichst du mich über die Angaben im Impressum.{/if}
    </p>
  </section>

  {#if IMPRINT}
    <section data-testid="imprint">
      <h2>Impressum</h2>
      <p class="imprint">{IMPRINT}</p>
    </section>
  {/if}
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding-bottom: 24px;
  }

  h1 {
    margin: 0;
  }

  h2 {
    font-size: 1.2rem;
    margin-bottom: 6px;
  }

  p {
    line-height: 1.5;
    margin: 0;
  }

  .lead {
    font-size: 1.05rem;
  }

  .imprint {
    white-space: pre-line;
  }
</style>
