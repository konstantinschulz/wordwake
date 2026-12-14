// The phone's back button (and the browser's) goes back through the app's
// screens: every screen the player opens is an entry in the browser history,
// marked with its depth ({ wordwake: 2 }). The screens themselves stay in
// memory, in a stack: a round or a result cannot be rebuilt from a URL.
//
//   Start → Info → Datenschutz   back: Info, back: Start
//   Start → Runde → Ergebnis     the result replaces the round: back is Start
//
// Forward (after back) has no screen to return to: it is undone.

/** `overlay`: how many entries of open dialogs lie above the screen's own one, this one included. */
type Entry = { wordwake: number; overlay?: number };

const depthOf = (state: unknown): number | undefined => {
  const d = (state as Entry | null)?.wordwake;
  return typeof d === 'number' ? d : undefined;
};

/** Dialog entries above the current screen's entry. */
const overlaysOf = (state: unknown): number => {
  const o = (state as Entry | null)?.overlay;
  return typeof o === 'number' ? o : 0;
};

/** The app's one ScreenHistory, for blockBack(). */
let current: ScreenHistory<unknown> | undefined;

export class ScreenHistory<S> {
  private stack: S[];
  /** Set by blockBack(): back from this screen asks first. */
  private blocker: (() => void) | undefined;
  /** Where home() is headed, until it is there (a dialog's own back step may land first). */
  private goal: number | undefined;

  constructor(
    first: S,
    private show: (screen: S) => void,
  ) {
    this.stack = [first];
    current = this as ScreenHistory<unknown>;
    history.replaceState({ wordwake: 0 } satisfies Entry, '');
    // The app scrolls each new screen to the top itself.
    history.scrollRestoration = 'manual';
    addEventListener('popstate', (event) => this.pop(event.state));
  }

  get depth(): number {
    return this.stack.length - 1;
  }

  /** Opens a screen on top of the current one: back returns to it. */
  open(screen: S): void {
    this.stack.push(screen);
    history.pushState({ wordwake: this.depth } satisfies Entry, '');
    this.show(screen);
  }

  /** Replaces the current screen, without a history entry (the result replaces its round). */
  replace(screen: S): void {
    this.stack[this.depth] = screen;
    this.show(screen);
  }

  /** One screen back, like the back button. */
  back(): void {
    // In one step past the entries of dialogs still open (two steps in a row can merge into one).
    if (this.depth > 0) history.go(-(1 + overlaysOf(history.state)));
  }

  /** Back to the first screen (the start). */
  home(): void {
    if (this.depth === 0) return;
    this.goal = 0;
    history.go(-(this.depth + overlaysOf(history.state)));
  }

  /** See blockBack(). */
  block(onBack: () => void): (stepBack?: boolean) => void {
    history.pushState({ wordwake: this.depth, overlay: overlaysOf(history.state) + 1 } satisfies Entry, '');
    this.blocker = onBack;
    return (stepBack = true) => {
      if (this.blocker !== onBack) return;
      this.blocker = undefined;
      if (stepBack && overlaysOf(history.state) > 0) history.back(); // the guard entry goes
    };
  }

  private pop(state: unknown): void {
    const depth = depthOf(state);
    // Not ours (or a page loaded before this one): leave it to the browser.
    if (depth === undefined) return;
    if (this.blocker) {
      if (depth < this.depth) {
        // Back below the screen: straight forward to its guard entry again (no new entry), then ask.
        history.go(this.depth - depth + 1);
        this.blocker();
      } else if (depth === this.depth && overlaysOf(state) === 0) {
        this.blocker(); // back from the guard entry to the screen's own
      }
      // Else: landed on the guard entry again.
      return;
    }
    if (depth < this.depth) {
      this.stack.length = depth + 1;
      this.show(this.stack[depth]);
    } else if (depth > this.depth) {
      history.go(this.depth - depth);
      return;
    }
    if (this.goal !== undefined && this.depth > this.goal) history.go(this.goal - this.depth);
    else this.goal = undefined;
    // Equal: a dialog on this screen was closed (see backCloses).
  }
}

/**
 * A dialog the back button closes, instead of leaving the screen behind it.
 * Call it when the dialog opens, with what closes it; call what it returns
 * when the dialog closes in any other way (a button, Escape). Pass `false`
 * when the screen is left right after: ScreenHistory then steps past the
 * dialog's entry itself.
 */
export function backCloses(close: () => void): (stepBack?: boolean) => void {
  const depth = depthOf(history.state) ?? 0;
  const overlay = overlaysOf(history.state) + 1;
  history.pushState({ wordwake: depth, overlay } satisfies Entry, '');
  let open = true;
  const done = () => {
    open = false;
    removeEventListener('popstate', onPop);
  };
  const onPop = () => {
    if (!open) return;
    done();
    close();
  };
  addEventListener('popstate', onPop);
  return (stepBack = true) => {
    if (!open) return;
    done();
    if (stepBack) history.back(); // take the dialog's entry away again
  };
}

/**
 * While a screen must not be left by mistake (a running round): back stays on
 * it and calls `onBack` instead, every time. Returns what lifts the block;
 * call it with `false` when the screen is left right after (ScreenHistory
 * steps past the guard entry itself).
 *
 * One guard entry above the screen's own, pushed once: back gestures go
 * between the two. One that lands below the screen anyway (Chrome skips
 * entries a page added without a tap) goes forward to the guard again.
 * The guard is never pushed again from a back gesture: such entries are
 * the ones Chrome skips.
 */
export function blockBack(onBack: () => void): (stepBack?: boolean) => void {
  return current?.block(onBack) ?? (() => {});
}
