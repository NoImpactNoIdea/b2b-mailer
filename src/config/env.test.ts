import { describe, expect, it } from 'vitest';
import { env } from './env';

describe('env', () => {
  it('loads with NODE_ENV=test by default in vitest', () => {
    expect(env.NODE_ENV).toBe('test');
    expect(env.isTest).toBe(true);
    expect(env.isProd).toBe(false);
  });

  it('honors the test SESSION_SECRET override', () => {
    expect(env.SESSION_SECRET.length).toBeGreaterThan(0);
  });

  it('coerces PORT to a number', () => {
    expect(typeof env.PORT).toBe('number');
    expect(env.PORT).toBeGreaterThan(0);
  });

  it('uses silent log level in test', () => {
    expect(env.LOG_LEVEL).toBe('silent');
  });
});
