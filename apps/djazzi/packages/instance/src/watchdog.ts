import http from 'node:http';

// The server's watchdog (08/12/2026). Fly's health check only reports: a
// rowboat-server whose event loop is stuck keeps its process alive, fails
// every check, answers no request, and the machine stays like that until
// someone restarts it by hand (dawn-brook-2393 on 08/12/2026, frozen from
// 15:12 until restarted). The gate lives in another process, so it can tell:
// it asks the server's /health, and after enough misses in a row it kills
// the server. The instance then exits and Fly restarts the machine
// (restart policy on-failure).

export interface WatchdogOptions {
  /** True when the server answered in time. */
  probe: () => Promise<boolean>;
  /** Called once, when the server missed `maxMisses` probes in a row. */
  onStuck: (misses: number) => void;
  intervalMs?: number;
  maxMisses?: number;
  /** Time left to the server to boot before the first probe. */
  graceMs?: number;
  now?: () => number;
}

export interface Watchdog {
  /** One probe; exposed for tests. */
  tick(): Promise<void>;
  start(): void;
  stop(): void;
}

export function createWatchdog({
  probe,
  onStuck,
  intervalMs = 30_000,
  maxMisses = 4,
  graceMs = 120_000,
  now = Date.now,
}: WatchdogOptions): Watchdog {
  let misses = 0;
  let lastTick = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const schedule = (delay: number) => {
    if (stopped) return;
    timer = setTimeout(() => void tick().then(() => schedule(intervalMs)), delay);
    timer.unref?.();
  };

  async function tick(): Promise<void> {
    if (stopped) return;
    const at = now();
    // A machine woken from suspension finds its timers late: the misses
    // before the sleep say nothing about the server now.
    if (lastTick && at - lastTick > intervalMs * 3) misses = 0;
    lastTick = at;
    const ok = await probe().catch(() => false);
    if (stopped) return;
    if (ok) {
      misses = 0;
      return;
    }
    misses += 1;
    if (misses >= maxMisses) {
      stopped = true;
      clearTimeout(timer);
      onStuck(misses);
    }
  }

  return {
    tick,
    start: () => schedule(graceMs),
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

/** GET /health on loopback: any answer below 500 within the timeout counts. */
export function httpProbe(port: number, timeoutMs = 10_000, host = '127.0.0.1'): () => Promise<boolean> {
  return () =>
    new Promise((resolve) => {
      const req = http.get({ host, port, path: '/health', timeout: timeoutMs }, (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => resolve(false));
    });
}
