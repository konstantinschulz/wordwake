<!--
  "Was steckt dahinter?": what each game practises, what research says about
  it, and where the evidence stops. Every source was checked before it was
  cited; claims without a source are marked as ideas.
-->
<script lang="ts">
  import { REVIEW_DAYS } from '../lib/review';

  interface Props {
    onBack: () => void;
  }
  let { onBack }: Props = $props();
</script>

<main>
  <div class="top">
    <button class="link" onclick={onBack}>‹ Zurück</button>
  </div>

  <h1>Was steckt dahinter?</h1>
  <p class="lead">
    Wordwake übt etwas Bestimmtes: Wörter, die du kennst, schnell wiederzufinden. Hier steht, was die Forschung dazu
    sagt – und wo ihre Aussagen aufhören.
  </p>

  <section>
    <h2>Zungenspitze</h2>
    <p>
      Du weißt, dass du ein Wort kennst, kennst vielleicht schon den Anfang, aber es kommt nicht: Diesen Zustand haben
      Roger Brown und David McNeill 1966 zum ersten Mal im Labor hervorgerufen, mit Umschreibungen seltener Wörter.
      Mit dem Alter kommt er häufiger vor, besonders bei Namen. Eine verbreitete Erklärung ist, dass nicht das Wissen
      verloren geht, sondern die Verbindung von der Bedeutung zum Klang des Wortes schwächer wird (Burke und andere,
      1991). Die Zungenspitze erzeugt genau diesen Zustand und gibt dir Buchstabe für Buchstabe Hilfe, um ihn
      aufzulösen.
    </p>
    <p data-testid="about-difficulty">
      Die Wörter werden seltener, je mehr du errätst, und wieder geläufiger, wenn es zu schwer wird. Robert Bjork
      (1994) beschreibt „erwünschte Erschwernisse“: Was das Üben schwerer macht, kann das Behalten fördern – solange
      man die Schwierigkeit bewältigen kann. Deshalb zielt die App darauf, dass du die meisten Wörter errätst, aber
      nicht alle. Wie sie das einstellt, ist eine Faustregel, keine erforschte Formel.
    </p>
  </section>

  <section>
    <h2>Anfangsbuchstabe und Wortanfang</h2>
    <p>
      In kurzer Zeit möglichst viele Wörter zu einem Buchstaben zu finden, ähnelt Aufgaben zur Wortflüssigkeit, mit
      denen Fachleute den Wortabruf prüfen. Wer sie übt, wird darin besser. Ob das über das Spiel hinaus hilft, steht
      unten bei den Grenzen.
    </p>
  </section>

  <section>
    <h2>Wortkette</h2>
    <p>
      Deutsch baut viele Wörter aus Teilen: Haus, Tür, Haustür. Die Wortkette lenkt den Blick auf diese Bausteine.
      Das ist eine Idee aus der Sprachdidaktik, keine eigens untersuchte Wirkung dieses Spiels.
    </p>
  </section>

  <section data-testid="about-review">
    <h2>Wörter, die wiederkommen</h2>
    <p>
      Ein Wort, das du bei einem Rätsel verpasst hast, kommt nach {REVIEW_DAYS[0]}, {REVIEW_DAYS[1]} und
      {REVIEW_DAYS[2]} Tagen wieder. Zwei gut belegte Befunde stecken darin: Etwas selbst abzurufen festigt es besser,
      als es noch einmal anzusehen (Roediger und Karpicke, 2006). Und Wiederholungen mit Abstand halten länger als
      Wiederholungen am Stück (Cepeda und andere, 2006, eine Auswertung von über 300 Experimenten). Dass es sich dabei
      schwerer anfühlt, gehört dazu (siehe oben, Bjork). Die Abstände 1, 3 und 7 Tage
      sind eine vernünftige Wahl, kein bewiesenes Optimum.
    </p>
  </section>

  <section data-testid="about-meaning">
    <h2>Kurz erklärt</h2>
    <p>
      Nach einer Runde stehen seltene Wörter mit einer kurzen Bedeutung da. Wer über die Bedeutung eines Wortes
      nachdenkt, behält es besser als jemand, der nur auf Schreibweise oder Klang achtet. Das haben Fergus Craik und
      Endel Tulving 1975 in zehn Experimenten gezeigt, aufbauend auf der Idee der „Verarbeitungstiefe“ (Craik und
      Lockhart, 1972). Wie lange dieser Vorteil anhält, ist allerdings umstritten. Die Bedeutungen stammen aus dem
      Wiktionary und sind gekürzt.
    </p>
  </section>

  <section>
    <h2>Mit Kindern</h2>
    <p>
      Bei Kindern von 4 bis 6 Jahren hing die Sprachentwicklung enger mit der Zahl der Gesprächswechsel mit
      Erwachsenen zusammen als mit der Zahl der Wörter, die sie hörten (Romeo und andere, 2018). Das ist eine
      Beobachtung an 36 Kindern, kein Experiment. Dass offene Fragen, Zeit zum Antworten und das Aufgreifen der Worte
      des Kindes die Sprache fördern, zeigen dagegen Versuche zum dialogischen Vorlesen (Whitehurst und andere, 1988).
      Daher kommen die Gesprächsimpulse in der Wortkette für Kinder: Das Spiel ist der Anlass, das Gespräch ist die
      Hauptsache.
    </p>
  </section>

  <section class="card limits" data-testid="about-limits">
    <h2>Was Wordwake nicht verspricht</h2>
    <p>
      Eine große Übersicht über Studien zu „Gehirntraining“ fand: Geübte Aufgaben werden besser, sehr ähnliche
      manchmal auch, für Vorteile im Alltag gibt es kaum Belege (Simons und andere, 2016). Wordwake verspricht deshalb
      weder ein besseres Gedächtnis allgemein noch Schutz vor Demenz. Es ist ein Spiel mit Wörtern, das dich die
      Wörter üben lässt, die es abfragt – und hoffentlich Spaß macht.
    </p>
  </section>

  <section>
    <h2>Quellen</h2>
    <ul class="sources">
      <li>
        Brown, R. &amp; McNeill, D. (1966). The “tip of the tongue” phenomenon. <i>Journal of Verbal Learning and Verbal
          Behavior</i>, 5, 325–337.
      </li>
      <li>
        Burke, D. M., MacKay, D. G., Worthley, J. S. &amp; Wade, E. (1991). On the tip of the tongue: What causes word
        finding failures in young and older adults? <i>Journal of Memory and Language</i>, 30(5), 542–579.
        <a href="https://doi.org/10.1016/0749-596X(91)90026-G">doi</a>
      </li>
      <li>
        Craik, F. I. M. &amp; Lockhart, R. S. (1972). Levels of processing: A framework for memory research. <i
          >Journal of Verbal Learning and Verbal Behavior</i
        >, 11, 671–684.
      </li>
      <li>
        Craik, F. I. M. &amp; Tulving, E. (1975). Depth of processing and the retention of words in episodic memory.
        <i>Journal of Experimental Psychology: General</i>, 104(3), 268–294.
      </li>
      <li>
        Roediger, H. L. &amp; Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term
        retention. <i>Psychological Science</i>, 17(3), 249–255.
        <a href="https://pubmed.ncbi.nlm.nih.gov/16507066/">PubMed</a>
      </li>
      <li>
        Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T. &amp; Rohrer, D. (2006). Distributed practice in verbal recall
        tasks: A review and quantitative synthesis. <i>Psychological Bulletin</i>, 132(3), 354–380.
        <a href="https://pubmed.ncbi.nlm.nih.gov/16719566/">PubMed</a>
      </li>
      <li>
        Bjork, R. A. (1994). Memory and metamemory considerations in the training of human beings. In J. Metcalfe &amp;
        A. Shimamura (Hrsg.), <i>Metacognition: Knowing about knowing</i> (S. 185–205). MIT Press.
      </li>
      <li>
        Romeo, R. R. und andere (2018). Beyond the 30-million-word gap: Children’s conversational exposure is associated
        with language-related brain function. <i>Psychological Science</i>, 29(5), 700–710.
        <a href="https://doi.org/10.1177/0956797617742725">doi</a>
      </li>
      <li>
        Whitehurst, G. J. und andere (1988). Accelerating language development through picture book reading.
        <i>Developmental Psychology</i>, 24(4), 552–559.
      </li>
      <li>
        Simons, D. J. und andere (2016). Do “brain-training” programs work? <i>Psychological Science in the Public
          Interest</i>, 17(3), 103–186.
        <a href="https://doi.org/10.1177/1529100616661983">doi</a>
      </li>
    </ul>
  </section>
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

  .limits {
    padding: 14px 16px;
    border-color: var(--sun-text);
  }

  .sources {
    margin: 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 0.85rem;
    line-height: 1.4;
    color: var(--mist);
    overflow-wrap: anywhere;
  }
</style>
