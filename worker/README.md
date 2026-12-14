# Erinnerungsdienst (optional)

Ein kleiner Cloudflare Worker, der Geräten eine Erinnerung schickt, deren Browser das nicht selbst kann: vor allem Safari auf iPhone und iPad, außerdem Firefox. Ohne ihn funktioniert die App ganz normal. Die Erinnerung gibt es dann nur in Chrome und Edge auf Android, mit installierter App.

**Was er speichert:** pro Gerät, das die Erinnerung eingeschaltet hat, die Push-Adresse (eine zufällige URL des Push-Dienstes von Apple, Google, Mozilla oder Microsoft) und das Datum der letzten Runde. Keine Wörter, keine Namen, keine Konten. Beim Ausschalten wird der Eintrag gelöscht.

**Was er tut:** Einmal täglich um 16 Uhr UTC prüft er mit `src/lib/reminder.js`, ob eine Erinnerung fällig ist (5 Tage ohne Runde, noch keine für diese Pause). Dann schickt er eine Push-Nachricht ohne Inhalt. Der Service Worker der App zeigt daraufhin einen der Witze an.

Kosten: Für ein paar hundert Geräte reicht der kostenlose Tarif von Cloudflare (Workers und KV).

## Einrichten

Alle Befehle im Ordner `worker/`. Wrangler muss nicht installiert werden, `npx` holt es.

1. **Bei Cloudflare anmelden:** `npx wrangler login`
2. **Speicher anlegen:** `npx wrangler kv namespace create SUBSCRIPTIONS`. Die ausgegebene `id` in `wrangler.toml` eintragen.
3. **Schlüsselpaar erzeugen:** `node ../tools/vapid-keys.mjs`. Das gibt `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` aus.
4. **`wrangler.toml` ausfüllen:**
   - `VAPID_PUBLIC_KEY`: den öffentlichen Schlüssel.
   - `ALLOWED_ORIGINS`: wo die App läuft, nur Schema und Host, z. B. `https://name.github.io`.
   - `VAPID_SUBJECT`: die Adresse der App, z. B. `https://name.github.io/wordwake/`. Darüber können die Push-Dienste den Betrieb kontaktieren. Statt der URL geht auch `mailto:…`, die Adresse steht dann aber in jedem Token, das an die Push-Dienste geht.
5. **Privaten Schlüssel als Geheimnis hinterlegen:** `npx wrangler secret put VAPID_PRIVATE_KEY`, dann den Schlüssel einfügen. Er gehört nirgends sonst hin, auch nicht ins Repository.
6. **Veröffentlichen:** `npx wrangler deploy`. Wrangler nennt die Adresse, z. B. `https://wordwake-push.name.workers.dev`.
7. **App mit dem Dienst bauen:** Im GitHub-Repository unter Settings → Secrets and variables → Actions → Variables zwei Variablen anlegen:
   - `PUSH_URL`: die Adresse aus Schritt 6.
   - `VAPID_PUBLIC_KEY`: den öffentlichen Schlüssel.

   Der nächste Push auf `main` baut die App mit dem Dienst. Lokal geht das mit einer `.env.local` (wird nicht eingecheckt): `VITE_PUSH_URL=…` und `VITE_VAPID_PUBLIC_KEY=…`. Für Tests mit `npm run preview` gehört dann `http://localhost:4173` mit in `ALLOWED_ORIGINS`.

**Abschalten:** Die beiden Variablen löschen. Die App baut dann ohne den Dienst und erwähnt ihn nicht. Mit `npx wrangler delete` verschwindet auch der Worker mit allen Einträgen.

**Schlüssel wechseln:** Mit einem neuen Schlüsselpaar werden alle bisherigen Push-Adressen ungültig. Wer die Erinnerung weiter möchte, muss sie aus- und wieder einschalten. Deshalb den Schlüssel nur wechseln, wenn der private Schlüssel bekannt geworden ist.

## Prüfen

- `npx vitest run worker` testet Signatur, Prüfungen und den täglichen Lauf.
- `npx wrangler tail` zeigt die Logs des laufenden Workers.
- `npx wrangler dev --test-scheduled` startet ihn lokal. `curl "http://localhost:8787/__scheduled"` löst dann den täglichen Lauf aus.

## Meldungen von Wrangler

- **„`cf` 1.0 is now Cloudflare's recommended default CLI“:** nur ein Hinweis. Wrangler bleibt für Workers voll unterstützt, und alle Befehle hier nutzen Wrangler. `WRANGLER_HIDE_BANNER=true` blendet ihn aus.
- **„npm warn deprecated node-domexception“:** kommt aus einer Abhängigkeit von Wrangler selbst, nicht aus diesem Projekt. Harmlos, und von hier aus nicht zu beheben.
- **`workers_dev` und `preview_urls`** stehen ausdrücklich in `wrangler.toml`: Die workers.dev-Adresse ist die, die die App nutzt. Vorschau-Adressen für einzelne Versionen sind aus, weil sie nur weitere Adressen mit denselben Daten wären.
