import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { createWatchdog, httpProbe } from '../src/watchdog.js';

// A rowboat-server stuck without dying (08/12/2026): the gate restarts it.

function watchdog(answers: boolean[], opts: { now?: () => number } = {}) {
  const stuck: number[] = [];
  const dog = createWatchdog({
    probe: async () => answers.shift() ?? true,
    onStuck: (misses) => stuck.push(misses),
    intervalMs: 30_000,
    maxMisses: 3,
    now: opts.now,
  });
  return { dog, stuck };
}

describe('the server watchdog', () => {
  it('leaves a server that answers alone', async () => {
    const { dog, stuck } = watchdog([true, true, true, true]);
    for (let i = 0; i < 4; i++) await dog.tick();
    expect(stuck).toEqual([]);
  });

  it('restarts a server that missed enough checks in a row, once', async () => {
    const { dog, stuck } = watchdog([false, false, false, false, false]);
    for (let i = 0; i < 5; i++) await dog.tick();
    expect(stuck).toEqual([3]);
  });

  it('forgives a miss followed by an answer', async () => {
    const { dog, stuck } = watchdog([false, false, true, false, false, true]);
    for (let i = 0; i < 6; i++) await dog.tick();
    expect(stuck).toEqual([]);
  });

  it('counts a probe that throws as a miss', async () => {
    const stuck: number[] = [];
    const dog = createWatchdog({ probe: () => Promise.reject(new Error('boom')), onStuck: (m) => stuck.push(m), maxMisses: 2 });
    await dog.tick();
    await dog.tick();
    expect(stuck).toEqual([2]);
  });

  it('starts counting afresh after the machine slept (suspension)', async () => {
    let t = 0;
    const { dog, stuck } = watchdog([false, false, false, false], { now: () => t });
    await dog.tick();
    t += 30_000;
    await dog.tick();
    t += 60 * 60_000; // suspended for an hour
    await dog.tick();
    t += 30_000;
    await dog.tick();
    expect(stuck).toEqual([]);
  });

  it('does nothing once stopped', async () => {
    const { dog, stuck } = watchdog([false, false, false]);
    dog.stop();
    for (let i = 0; i < 3; i++) await dog.tick();
    expect(stuck).toEqual([]);
  });
});

describe('the health probe', () => {
  async function serve(handler: http.RequestListener) {
    const server = http.createServer(handler);
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    return { server, port: (server.address() as { port: number }).port };
  }

  it('counts an answer as alive', async () => {
    const { server, port } = await serve((_req, res) => res.end('{"ok":true}'));
    expect(await httpProbe(port)()).toBe(true);
    server.close();
  });

  it('counts a server error, a refusal and a silence as misses', async () => {
    const failing = await serve((_req, res) => {
      res.statusCode = 503;
      res.end();
    });
    expect(await httpProbe(failing.port)()).toBe(false);
    failing.server.close();

    const silent = await serve(() => {});
    expect(await httpProbe(silent.port, 100)()).toBe(false);
    silent.server.closeAllConnections();
    silent.server.close();

    expect(await httpProbe(silent.port, 100)()).toBe(false);
  });
});
