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
  /** Running, but held while the next task loads (a new start word). */
  paused = $state(false);
  remaining = $state(0);
  total = $state(0);

  #endAt = 0;
  #timer: ReturnType<typeof setInterval> | undefined;
  #onEnd: () => void;
  /** The round's screen is gone: nothing may start the time again (a late resume() of a cancelled round). */
  #disposed = false;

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

  /** A different length, chosen before the start. */
  setSeconds(seconds: number) {
    if (this.phase !== 'ready' || seconds * 1000 === this.total) return;
    this.total = seconds * 1000;
    this.remaining = this.total;
  }

  start() {
    if (this.phase !== 'ready' || this.#disposed) return;
    this.phase = 'running';
    this.#run();
  }

  /** Holds the time; resume() goes on with what was left. */
  pause() {
    if (this.phase !== 'running' || this.paused) return;
    this.remaining = Math.max(0, this.#endAt - performance.now());
    this.paused = true;
    clearInterval(this.#timer);
  }

  resume() {
    if (this.phase !== 'running' || !this.paused || this.#disposed) return;
    this.paused = false;
    this.#run();
  }

  #run() {
    this.#endAt = performance.now() + this.remaining;
    this.#timer = setInterval(() => {
      this.remaining = Math.max(0, this.#endAt - performance.now());
      if (this.remaining === 0) this.finish();
    }, 100);
  }

  finish() {
    if (this.phase === 'done' || this.#disposed) return;
    this.phase = 'done';
    this.paused = false;
    clearInterval(this.#timer);
    this.#onEnd();
  }

  dispose() {
    this.#disposed = true;
    clearInterval(this.#timer);
  }
}
