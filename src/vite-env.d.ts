/// <reference types="vite/client" />

/** The app version from package.json (CalVer: 2026.12.1). */
declare const __APP_VERSION__: string;
/** The commit it was built from ("a1b2c3d", "+" for uncommitted changes), or "". */
declare const __APP_COMMIT__: string;

interface ImportMetaEnv {
  /** Where reports go: a URL with "{text}", see src/lib/feedback.ts. */
  readonly VITE_FEEDBACK_URL?: string;
  /** The optional push server for reminders (worker/), e.g. "https://wordwake-push.name.workers.dev". */
  readonly VITE_PUSH_URL?: string;
  /** Its public VAPID key (base64url). Both must be set, see src/lib/notify.ts. */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  /** The imprint (name, address, contact), shown on the privacy page; line breaks are kept. */
  readonly VITE_IMPRINT?: string;
}
