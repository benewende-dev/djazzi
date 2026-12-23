import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Without HARBOR_MODE=deployment, Harbor starts its development server and
// writes the upstream's demo team into the production database.
describe('the Fly settings of Harbor', () => {
  const toml = readFileSync(new URL('../fly.toml', import.meta.url), 'utf8');
  const env = Object.fromEntries([...toml.matchAll(/^\s+([A-Z][A-Z0-9_]*) = "([^"]*)"$/gm)].map((m) => [m[1], m[2]]));

  it('runs the deployment server, on our own address and sign-in', () => {
    expect(env.HARBOR_MODE).toBe('deployment');
    expect(env.APEX_DOMAIN).toBe('spaces.djazzi.com');
    expect(env.AUTH_ISSUER).toBe('https://app.djazzi.com/auth/v1');
  });

  it('gives the variables the server requires in that mode', () => {
    const main = readFileSync(new URL('../../../../harbor/packages/server/src/main.ts', import.meta.url), 'utf8');
    const required = /const required = \[([^\]]+)\]/.exec(main)?.[1]?.match(/[A-Z_]+/g) ?? [];
    expect(required.length).toBeGreaterThan(0);
    // DATABASE_URL is a Fly secret, never written here.
    for (const name of required.filter((n) => n !== 'DATABASE_URL')) expect(env[name], name).toBeTruthy();
    expect(env.DATABASE_URL).toBeUndefined();
  });
});
