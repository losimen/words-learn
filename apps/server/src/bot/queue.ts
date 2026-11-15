// Per-key serialisation of asynchronous tasks: the updates of one user are handled strictly one after another,
// different users run concurrently.

interface Lane {
  /** settles when every task accepted so far has settled; never rejects */
  tail: Promise<void>;
  /** tasks accepted and not settled yet: the running one plus the waiting ones */
  open: number;
}

export class KeyedQueue {
  private readonly lanes = new Map<number, Lane>();
  private waiters: Array<() => void> = [];

  /** `limit` = how many tasks of one key may WAIT (the running one not counted); default 20. */
  constructor(private readonly limit: number = 20) {}

  /**
   * Runs `task` after all earlier tasks with the same key have settled (fulfilled or rejected).
   * Resolves `false` — without running the task — when `limit` tasks of that key are already waiting.
   */
  async run(key: number, task: () => Promise<void>): Promise<boolean> {
    const lane = this.lanes.get(key) ?? { tail: Promise.resolve(), open: 0 };
    // `open` counts the running task too, so `limit` waiting tasks mean `limit + 1` open ones.
    if (lane.open > this.limit) return false;
    lane.open += 1;
    this.lanes.set(key, lane);

    const turn = lane.tail.then(task);
    lane.tail = turn.then(
      () => undefined,
      () => undefined,
    );
    try {
      await turn;
    } finally {
      lane.open -= 1;
      if (lane.open === 0) this.lanes.delete(key);
      if (this.lanes.size === 0) this.release();
    }
    return true;
  }

  /** Resolves when no task is running or queued. */
  idle(): Promise<void> {
    if (this.lanes.size === 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.waiters.push(resolve);
    });
  }

  private release(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const resolve of waiters) resolve();
  }
}
