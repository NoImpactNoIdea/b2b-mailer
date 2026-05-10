import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { SIGNAL_TYPES, VERTICALS, toPublicMailer, type MailerDoc } from './Mailer';

/**
 * `toPublicMailer` is the only seam between the Mongo model and the wire
 * payload the SPA receives, so it deserves explicit pinning. The tests
 * verify:
 *   - `_id` is renamed to `id` (string)
 *   - every public field on `PublicMailer` is present
 *   - no Mongo-only fields leak (e.g. `_id`, `createdAt`)
 *   - `aiEnrichmentEnabled` and `isPublic` default to true on legacy docs
 *     missing the flags
 */

const buildDoc = (overrides: Partial<MailerDoc> = {}): MailerDoc => {
  const id = new mongoose.Types.ObjectId();
  return {
    _id: id,
    slug: 'hail-roof-alert',
    name: 'Hail Roof Alert',
    description: 'Notify roofers when penny-sized hail hits a watched ZIP.',
    vertical: 'roofing',
    signalType: 'hail',
    cadenceMinutes: 60,
    active: true,
    isPublic: true,
    aiEnrichmentEnabled: true,
    ...overrides,
  } as MailerDoc;
};

describe('toPublicMailer', () => {
  it('projects a Mailer doc into the wire shape with id (string) and no _id', () => {
    const doc = buildDoc();
    const out = toPublicMailer(doc);
    expect(out.id).toBe(doc._id.toString());
    expect(out).not.toHaveProperty('_id');
  });

  it('emits exactly the documented PublicMailer keys', () => {
    const out = toPublicMailer(buildDoc());
    expect(Object.keys(out).sort()).toEqual(
      [
        'active',
        'aiEnrichmentEnabled',
        'cadenceMinutes',
        'description',
        'id',
        'isPublic',
        'name',
        'signalType',
        'slug',
        'vertical',
      ].sort(),
    );
  });

  it('defaults aiEnrichmentEnabled to true when the field is missing', () => {
    // Pre-AI-feature documents in production may not carry the flag.
    // toPublicMailer should default it ON so the SPA never sees `undefined`.
    const legacy = buildDoc();
    delete (legacy as { aiEnrichmentEnabled?: boolean }).aiEnrichmentEnabled;
    const out = toPublicMailer(legacy);
    expect(out.aiEnrichmentEnabled).toBe(true);
  });

  it('defaults isPublic to true when the field is missing', () => {
    // Pre-isPublic-feature documents in production won't carry the flag.
    // The seed will eventually backfill on next run, but until then
    // toPublicMailer should default ON so the catalog stays fully visible.
    const legacy = buildDoc();
    delete (legacy as { isPublic?: boolean }).isPublic;
    const out = toPublicMailer(legacy);
    expect(out.isPublic).toBe(true);
  });

  it('preserves isPublic=false for the dev/demo signal', () => {
    const out = toPublicMailer(buildDoc({ isPublic: false }));
    expect(out.isPublic).toBe(false);
  });

  it('preserves vertical and signalType verbatim', () => {
    const out = toPublicMailer(buildDoc({ vertical: 'plumbing', signalType: 'freeze' }));
    expect(out.vertical).toBe('plumbing');
    expect(out.signalType).toBe('freeze');
  });
});

describe('Mailer model invariants', () => {
  it('VERTICALS and SIGNAL_TYPES are non-empty and unique', () => {
    expect(VERTICALS.length).toBeGreaterThan(0);
    expect(new Set(VERTICALS).size).toBe(VERTICALS.length);
    expect(SIGNAL_TYPES.length).toBeGreaterThan(0);
    expect(new Set(SIGNAL_TYPES).size).toBe(SIGNAL_TYPES.length);
  });

  it('all SIGNAL_TYPES values are stable snake_case identifiers', () => {
    for (const sig of SIGNAL_TYPES) {
      expect(sig).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });
});
