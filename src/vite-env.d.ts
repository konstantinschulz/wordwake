/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where reports go: a URL with "{text}", see src/lib/feedback.ts. */
  readonly VITE_FEEDBACK_URL?: string;
}
