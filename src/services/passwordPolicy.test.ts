import { describe, expect, it } from 'vitest';
import { passwordSchema } from './passwordPolicy';

describe('passwordSchema', () => {
  it('accepts a strong password', () => {
    expect(() => passwordSchema.parse('correcthorse9battery')).not.toThrow();
  });

  it('rejects too-short passwords', () => {
    expect(() => passwordSchema.parse('abc1')).toThrow(/at least 10/i);
  });

  it('requires at least one letter', () => {
    expect(() => passwordSchema.parse('1234567890!!')).toThrow(/letter/i);
  });

  it('requires at least one number', () => {
    expect(() => passwordSchema.parse('abcdefghijkl')).toThrow(/number/i);
  });

  it('rejects passwords longer than 200 chars', () => {
    expect(() => passwordSchema.parse('a1' + 'x'.repeat(250))).toThrow();
  });
});
