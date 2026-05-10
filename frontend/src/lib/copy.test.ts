import { describe, expect, it } from 'vitest';
import { actions, dashboard, done, ui } from './copy';

/**
 * Guardrails on the user-facing lexicon.
 *
 * Two contracts we don't want to silently drift:
 *
 *   1. "Subscribe" must not appear in any user-facing label. We picked
 *      "Get alerts" / "Turn on alerts" / "Stop alerts" precisely because
 *      "Subscribe" reads as commitment / payment to most users. If a
 *      future copy edit reintroduces it, this test should fail.
 *
 *   2. The interpolators (e.g. `actions.stopAriaTemplate`, the dashboard
 *      count, the done-state body) must include their input — otherwise
 *      we've quietly broken the dynamic copy.
 */

describe('copy lexicon', () => {
  it('never uses the word "Subscribe" anywhere user-facing', () => {
    const allStrings = [
      ui.navSignals,
      ui.catalogPageTitle,
      ui.browseCta,
      ui.browseMoreCta,
      ui.backToCatalog,
      actions.getAlerts,
      actions.edit,
      actions.turnOn,
      actions.saveChanges,
      actions.stop,
      actions.stopAriaTemplate('Hail Alerts'),
      done.createdTitle,
      done.createdBody('Hail Alerts'),
      done.updatedTitle,
      done.updatedBody('Hail Alerts'),
      dashboard.emptyTitle,
      dashboard.emptyBody,
      dashboard.signalsOnRadar(3),
    ];

    for (const s of allStrings) {
      expect(s.toLowerCase(), `"${s}" should not contain "subscribe"`).not.toContain('subscribe');
    }
  });

  it('pluralizes the on-radar count correctly', () => {
    expect(dashboard.signalsOnRadar(0)).toBe('0 signals on your radar');
    expect(dashboard.signalsOnRadar(1)).toBe('1 signal on your radar');
    expect(dashboard.signalsOnRadar(5)).toBe('5 signals on your radar');
  });

  it('interpolates the mailer name into dynamic copy', () => {
    const name = 'Hail Alerts';
    expect(actions.stopAriaTemplate(name)).toContain(name);
    expect(done.createdBody(name)).toContain(name);
    expect(done.updatedBody(name)).toContain(name);
  });
});
