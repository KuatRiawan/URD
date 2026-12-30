import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Local development defaults', () => {
  it('uses Vite host checks and requires explicit opt-in for LAN exposure', () => {
    const config = readFileSync(resolve('vite.config.js'), 'utf8');
    expect(config).not.toMatch(/\b(?:allowedHosts|host)\s*:\s*true\b/);
  });
});
