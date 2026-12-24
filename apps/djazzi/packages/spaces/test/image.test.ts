import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The image installs from the package.json files copied before the sources.
// A package the upstream adds and we forget has no dependencies, and the
// build stops (agent-runtime, found at the deploy of 23/12/2026).
describe('the image of Harbor', () => {
  it('installs every package of the Harbor workspace', () => {
    const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
    const packages = new URL('../../../../harbor/packages/', import.meta.url);
    const names = readdirSync(packages).filter((name) => existsSync(new URL(`${name}/package.json`, packages)));
    expect(names).toContain('server');
    for (const name of names) {
      const dir = `apps/harbor/packages/${name}/`;
      expect(dockerfile, name).toContain(`COPY ${dir}package.json ${dir}\n`);
    }
  });
});
