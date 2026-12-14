/**
 * A short message after an action. The tone sets its colour (see .notice in
 * app.css): good when it worked, warn when it did not or needs something
 * more, info when it only says what changed.
 */
export interface Notice {
  text: string;
  tone: 'good' | 'warn' | 'info';
}
