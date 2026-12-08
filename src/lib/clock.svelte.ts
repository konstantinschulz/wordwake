// Countdown for one round, shared by all game modes.

export type Phase = 'ready' | 'running' | 'done';

export interface Feedback {
  kind: 'good' | 'warn' | 'info';
  text: string;
  /** Changes with every message, so the same text can animate again. */
  id: number;
}

let feedbackId = 0;
export const feedback = (kind: Feedback['kind'], text: string): Feedback => ({ kind, text, id: ++feedbackId });

export class RoundClock {
  phase: Phase = $state('ready');
  remaining = $state(0);
  readonly total: number;

  #endAt = 0;
  #timer: ReturnType<typeof setInterval> | undefined;
  #onEnd: () => void;

  constructor(seconds: number, onEnd: () => void) {
    this.total = seconds * 1000;
    this.remaining = this.total;
    this.#onEnd = onEnd;
  }

  get fraction() {
    return Math.max(0, this.remaining / this.total);
  }

  get secondsLeft() {
    return Math.ceil(this.remaining / 1000);
  }

  /** The last quarter of the round, at most 10 seconds. */
  get urgent() {
    return this.phase === 'running' && this.remaining <= Math.min(10_000, this.total / 4);
  }

  start() {
    if (this.phase !== 'ready') return;
    this.phase = 'running';
    this.#endAt = performance.now() + this.total;
    this.#timer = setInterval(() => {
      this.remaining = Math.max(0, this.#endAt - performance.now());
      if (this.remaining === 0) this.finish();
    }, 100);
  }

  finish() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    clearInterval(this.#timer);
    this.#onEnd();
  }

  dispose() {
    clearInterval(this.#timer);
  }
}
