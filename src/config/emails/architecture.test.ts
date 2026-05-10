import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(__dirname, '..', '..');
const EMAILS_DIR = __dirname;
const BASE_FILE = path.join(EMAILS_DIR, 'base.ts');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') return [];
      return walk(full);
    }
    if (full.endsWith('.ts') && !full.endsWith('.d.ts')) return [full];
    return [];
  });

/**
 * Strip JSDoc / block / line comments before scanning so that documentation
 * examples (e.g. "BAD: import sgMail from '@sendgrid/mail'") don't trip the
 * regex. We don't need a perfect parser — close enough is fine for a guardrail.
 */
const stripComments = (s: string): string =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '') // /* ... */ and JSDoc /** ... */
    .replace(/^\s*\/\/.*$/gm, ''); // // line comments at start of a line

const importsSendGrid = (raw: string) => {
  const content = stripComments(raw);
  return (
    /from\s+['"]@sendgrid\/mail['"]/.test(content) ||
    /require\(\s*['"]@sendgrid\/mail['"]\s*\)/.test(content)
  );
};

// Catches:
//   import ... from '../config/emails/base'
//   import ... from '../config/emails/base.ts'
//   import ... from '../config/emails/auth/authEmails'
//   import ... from '../config/emails/signals/signalEmails'
//
// Allows the public surface (`from '../config/emails'`) and the domain
// barrels (`from '../config/emails/auth'`).
const importsEmailInternal = (raw: string): boolean => {
  const content = stripComments(raw);
  const re = /from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const spec = m[1];
    if (!spec || !/\/config\/emails\//.test(spec)) continue;
    // Strip optional .ts extension and trailing slash for analysis.
    const cleaned = spec.replace(/\.ts$/, '').replace(/\/$/, '');
    // Allow the domain barrels (folder index): `.../config/emails/<domain>`.
    // Reject anything that points to a specific file like `.../config/emails/<domain>/<file>`
    // or to `.../config/emails/base`.
    const segmentsAfter = cleaned.split('/config/emails/')[1];
    if (!segmentsAfter) continue; // shouldn't happen given the test above
    if (segmentsAfter.includes('/')) return true; // points to a file inside a domain
    if (segmentsAfter === 'base') return true; // direct base import
  }
  return false;
};

describe('email layer architecture', () => {
  it('only src/config/emails/base.ts imports @sendgrid/mail', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (file === BASE_FILE) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (importsSendGrid(content)) offenders.push(path.relative(SRC_DIR, file));
    }
    expect(offenders).toEqual([]);
  });

  it('feature code never reaches into emails/ internals (must use the public barrel)', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (file.startsWith(EMAILS_DIR)) continue; // email layer itself is allowed
      const content = fs.readFileSync(file, 'utf8');
      if (importsEmailInternal(content)) offenders.push(path.relative(SRC_DIR, file));
    }
    expect(offenders).toEqual([]);
  });
});
