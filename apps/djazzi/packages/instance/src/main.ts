import { spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createGate } from './gate.js';
import { seedWorkdir } from './seed.js';
import { reaServer } from './rea.js';
import { LIBRARY_SOURCE } from './library.js';
import { startSchedulePublisher } from './schedule-publisher.js';
import { createWatchdog, httpProbe } from './watchdog.js';

// Instance entry point on Fly (roadmap phase 0, 30/09/2026): prepare the
// workdir, start the headless rowboat-server on loopback, open the gate.
// API_URL points core at the Djazzi control plane, never at Rowboat Labs
// (architecture §3.14); no POSTHOG_KEY is set, so core analytics stay off.

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const workDir = process.env.ROWBOAT_WORKDIR ?? '/data';
const serverPort = 3220;
// Where the server says that turns run (schedule-publisher.ts, 23/12/2026).
// Off the workdir, and gone at each start: what an earlier run was doing
// holds nothing.
const activityFile = path.join(tmpdir(), 'djazzi-activity.json');
rmSync(activityFile, { force: true });

await seedWorkdir({
  workDir,
  instanceToken: required('DJAZZI_INSTANCE_TOKEN'),
  serverKey: process.env.DJAZZI_SERVER_KEY || undefined,
  assistantModel: process.env.DJAZZI_ASSISTANT_MODEL ?? 'deepseek/deepseek-v4.1-flash',
  librarySource: LIBRARY_SOURCE,
  reaServer: reaServer(process.env, workDir, fileURLToPath(new URL('./rea-main.js', import.meta.url))),
  mediaServer: {
    command: process.execPath,
    args: [fileURLToPath(new URL('./media-mcp-main.js', import.meta.url))],
    env: { ROWBOAT_WORKDIR: workDir, API_URL: required('API_URL') },
  },
  cryptoServer: {
    command: process.execPath,
    args: [fileURLToPath(new URL('./crypto-mcp-main.js', import.meta.url))],
    env: { ROWBOAT_WORKDIR: workDir },
  },
  motionServer: {
    command: process.execPath,
    args: [fileURLToPath(new URL('./motion-mcp-main.js', import.meta.url))],
    // DJAZZI(13/10/2026): MCP stdio keeps a limited environment, so the
    // dedicated CAD interpreter must be passed explicitly to this server.
    env: { ROWBOAT_WORKDIR: workDir, API_URL: required('API_URL'), DJAZZI_CAD_PYTHON: process.env.DJAZZI_CAD_PYTHON ?? 'python3' },
  },
});

const child = spawn(process.execPath, [required('ROWBOAT_SERVER_ENTRY')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ROWBOAT_WORKDIR: workDir,
    ROWBOAT_SERVER_PORT: String(serverPort),
    DJAZZI_ACTIVITY_FILE: activityFile,
    API_URL: required('API_URL'),
    // Spaces cannot verify the instance token: core trades it there (core
    // auth/spaces-exchange.ts, control POST /v1/spaces/token).
    DJAZZI_SPACES_TOKEN_URL: `${required('API_URL').replace(/\/+$/, '')}/v1/spaces/token`,
    // The instance token is the session in oauth.json; the server needs no copy.
    DJAZZI_INSTANCE_TOKEN: '',
    // Same for the server key: it reads it from its file.
    DJAZZI_SERVER_KEY: '',
  },
});

// The server key, as seeded (seed.ts): what the gateway sends for the apps too.
const keyFile = path.join(workDir, 'server-key');
const serverKey = (): string | null => {
  try {
    return readFileSync(keyFile, 'utf8').trim() || null;
  } catch {
    return null;
  }
};
const gate = createGate({ targetPort: serverPort, apps: { port: 3210, serverKey } });
const port = Number(process.env.PORT ?? '8080');
gate.listen(port, '0.0.0.0', () => console.log(`[instance] gate on :${port} → 127.0.0.1:${serverPort}`));

// Scheduled wakes (07/11/2026): the control plane learns when to wake this
// machine for its next routine, and that it is at work while one runs.
startSchedulePublisher({
  workDir,
  serverUrl: `http://127.0.0.1:${serverPort}`,
  serverKey,
  controlUrl: required('API_URL'),
  instanceToken: required('DJAZZI_INSTANCE_TOKEN'),
  activityFile,
});

// A server stuck without dying is killed, so the exit below restarts it
// (watchdog.ts, 08/12/2026).
const watchdog = createWatchdog({
  probe: httpProbe(serverPort),
  onStuck: (misses) => {
    console.error(`[instance] rowboat-server stopped answering (${misses} health checks missed): restarting it`);
    child.kill('SIGKILL');
  },
});
watchdog.start();

// One process tree: if the server dies, the machine restarts it whole.
child.on('exit', (code, signal) => {
  console.error(`[instance] rowboat-server exited (${signal ?? code})`);
  watchdog.stop();
  gate.close();
  process.exit(code ?? 1);
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => child.kill(sig));
}
