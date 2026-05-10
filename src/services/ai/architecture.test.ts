import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(__dirname, '..', '..');
const AI_DIR = __dirname;
const RUN_CHAT_FILE = path.join(AI_DIR, 'runChat.ts');
const OPENAI_CLIENT_FILE = path.join(AI_DIR, 'openaiClient.ts');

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

const stripComments = (s: string): string =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const importsOpenAI = (raw: string): boolean => {
  const content = stripComments(raw);
  return (
    /from\s+['"]openai['"]/.test(content) ||
    /from\s+['"]openai\//.test(content) ||
    /require\(\s*['"]openai['"]\s*\)/.test(content)
  );
};

/**
 * Files OUTSIDE `src/services/ai/` must consume the public barrel only.
 * Reject imports that target a specific file or sub-module of the AI
 * subsystem (e.g. `services/ai/runChat`, `services/ai/openaiClient`).
 *
 * Allowed: `services/ai` (the barrel itself).
 * Rejected: `services/ai/anything-else`.
 */
const importsAIInternal = (raw: string): boolean => {
  const content = stripComments(raw);
  const re = /from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const spec = m[1];
    if (!spec || !/\/services\/ai\//.test(spec)) continue;
    const cleaned = spec.replace(/\.ts$/, '').replace(/\/$/, '');
    const segmentsAfter = cleaned.split('/services/ai/')[1];
    if (!segmentsAfter) continue;
    // Reject anything more specific than the barrel.
    return true;
  }
  return false;
};

describe('AI subsystem architecture', () => {
  it('only runChat.ts and openaiClient.ts import from the openai package', () => {
    const allowed = new Set([RUN_CHAT_FILE, OPENAI_CLIENT_FILE]);
    const offenders: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (allowed.has(file)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (importsOpenAI(content)) offenders.push(path.relative(SRC_DIR, file));
    }
    expect(offenders).toEqual([]);
  });

  it('feature code never reaches into ai/ internals (must use the public barrel)', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (file.startsWith(AI_DIR)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (importsAIInternal(content)) offenders.push(path.relative(SRC_DIR, file));
    }
    expect(offenders).toEqual([]);
  });
});
