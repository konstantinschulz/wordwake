// Sending the player's reports (words that should not count, wrong chain
// links …) to the developer, without a GitHub account.
//
// Where they go is set when the app is built, in VITE_FEEDBACK_URL: a URL
// with "{text}" where the reports go, e.g. the pre-filled link of a Google
// Form (…/viewform?usp=pp_url&entry.123456={text}) or a mailto: link
// (mailto:…?subject=Wordwake&body={text}). Without it, the phone's share
// sheet opens, or the text is copied.

import { MODES } from './modes';
import type { Notice } from './notice';
import { REPORT_REASONS, type Report } from './storage';

const TARGET: string | undefined = import.meta.env.VITE_FEEDBACK_URL || undefined;

/** Whether the reports go straight to the developer (or to the share sheet). */
export const DIRECT = !!TARGET;

/** Where reports go, for the privacy page: "docs.google.com", "E-Mail", or undefined (share sheet). */
export const TARGET_NAME: string | undefined = !TARGET
  ? undefined
  : TARGET.startsWith('mailto:')
    ? 'E-Mail'
    : (() => {
        try {
          return new URL(TARGET.replace('{text}', '')).hostname;
        } catch {
          return undefined;
        }
      })();

/** The reports as plain text, one per line. */
export function reportText(reports: Report[]): string {
  const lines = reports.map((r) => {
    const note = r.note ? ` – ${r.note}` : '';
    return `• „${r.word}“: ${REPORT_REASONS[r.reason]} (${r.context})${note}`;
  });
  const version = typeof __APP_VERSION__ === 'string' ? ` · Version ${__APP_VERSION__} ${__APP_COMMIT__}`.trimEnd() : '';
  return [`Wordwake-Meldungen (${reports.length})${version}:`, ...lines].join('\n');
}

/** Where a word came up, for a report: "Wortkette · nach Klinke · weiter mit Hammer". */
export function reportContext(mode: keyof typeof MODES, details: (string | undefined)[]): string {
  return [MODES[mode].title, ...details].filter(Boolean).join(' · ');
}

export type SendResult = 'opened' | 'shared' | 'copied' | 'cancelled' | 'failed';

/** What to tell the player after sending (nothing if they cancelled). */
export const SEND_NOTICES: Record<SendResult, Notice | null> = {
  opened: { text: 'Danke! Bitte schick das Formular noch ab.', tone: 'info' },
  shared: { text: 'Danke fürs Melden!', tone: 'good' },
  copied: { text: 'Text kopiert – schick ihn uns per Mail oder Messenger.', tone: 'good' },
  cancelled: null,
  failed: { text: 'Das hat nicht geklappt.', tone: 'warn' },
};

/** Sends the reports by the configured way; 'cancelled' if the player closed the share sheet. */
export async function sendReports(reports: Report[]): Promise<SendResult> {
  const text = reportText(reports);
  if (TARGET) {
    const url = TARGET.replace('{text}', encodeURIComponent(text));
    if (url.startsWith('mailto:')) location.href = url;
    else window.open(url, '_blank', 'noopener');
    return 'opened';
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Wordwake-Meldungen', text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
