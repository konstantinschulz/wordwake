// The one gentle reminder after a break. Plain JavaScript without imports:
// the build copies this file into the service worker (see vite.config.ts),
// and the app and the tests import it as a module.

/** Days without a round before the reminder. */
export const REMINDER_DAYS = 5;

/**
 * A small joke or teaser, never pressure or guilt. One is picked at random.
 * @type {{ title: string, body: string }[]}
 */
export const TEASERS = [
  { title: 'Psst …', body: '„Kuddelmuddel“, „Schnickschnack“ und „Firlefanz“ wollen mal wieder ausgeführt werden. 🐾' },
  { title: 'Kleines Rätsel', body: 'Was wird nasser, je mehr es trocknet? Das Handtuch. Und was wird wacher, je mehr man spielt? 🙂' },
  { title: 'Fun Fact', body: '„Donaudampfschifffahrt“ hat drei f hintereinander. Wie lang wird deine nächste Wortkette?' },
  { title: 'Die Zungenspitze hat angerufen', body: 'Sie hat da was auf der … na, du weißt schon. 👅' },
  { title: 'Wusstest du?', body: '„Kummerspeck“ und „Schnapsidee“ gibt es so fast nur im Deutschen. Was findest du heute?' },
  { title: 'Gerücht aus dem Wörterbuch', body: 'Angeblich wartet da ein Wort, das du seit Jahren nicht benutzt hast. 🕵️' },
  { title: 'Wortwetter', body: 'Heute: heiter bis wortreich, mit vereinzelten Geistesblitzen. ⚡' },
];

/**
 * Whether to remind now: reminders are on, the last round is at least
 * REMINDER_DAYS ago, and there was no reminder yet for this break. After the
 * next round there can be one again, after the next break.
 * @param {{ enabled?: boolean, lastPlayed?: string, remindedFor?: string } | undefined} meta
 * @param {Date} now
 */
export function shouldRemind(meta, now) {
  if (!meta || !meta.enabled || !meta.lastPlayed) return false;
  if (meta.remindedFor === meta.lastPlayed) return false;
  const days = (now.getTime() - new Date(meta.lastPlayed).getTime()) / 86_400_000;
  return days >= REMINDER_DAYS;
}

/** @param {number} random a number in [0, 1) */
export function pickTeaser(random) {
  return TEASERS[Math.floor(random * TEASERS.length) % TEASERS.length];
}

/** Where the app keeps what the service worker needs to know (it cannot read localStorage). */
export const META_CACHE = 'wordwake-meta';
export const META_URL = './__reminder.json';
export const SYNC_TAG = 'wordwake-reminder';
