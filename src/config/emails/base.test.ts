import { describe, expect, it } from 'vitest';
import { brand } from '../brand';
import {
  baseEmailStyles,
  emailTemplatesConfig,
  generateFooter,
  generateHeader,
  linkButtonStyle,
  wrapEmailHtml,
} from './base';

describe('email base (design system)', () => {
  it('header renders the app name as a text mark when no logo is configured', () => {
    const html = generateHeader();
    expect(html).toContain('class="email-header"');
    expect(html).toContain(emailTemplatesConfig.appName);
    // No logo URL configured in test env, so we should NOT see an <img>.
    expect(html).not.toMatch(/<img/);
  });

  it('footer always includes the app name and current year', () => {
    const html = generateFooter();
    const year = new Date().getUTCFullYear();
    expect(html).toContain(emailTemplatesConfig.appName);
    expect(html).toContain(String(year));
  });

  it('wrapEmailHtml composes a complete document with chrome + shared <style> block', () => {
    const html = wrapEmailHtml({
      bodyHtml: '<p>hello world</p>',
      preheader: 'Preview text',
      title: 'Smoke test',
    });

    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<style>');
    expect(html).toContain(baseEmailStyles.split('\n')[0]); // shared CSS block is present
    expect(html).toContain('class="email-header"');
    expect(html).toContain('class="email-card"');
    expect(html).toContain('<p>hello world</p>');
    expect(html).toContain('class="email-footer"');
    expect(html).toContain('Preview text');
  });

  it('shared style constants reference the design tokens (no hardcoded magic values)', () => {
    expect(linkButtonStyle).toContain(emailTemplatesConfig.colors.primary);
    expect(linkButtonStyle).toContain(emailTemplatesConfig.colors.primaryText);
    expect(linkButtonStyle).toContain(emailTemplatesConfig.borderRadius);
  });

  it('design tokens reflect the canonical brand identity', () => {
    expect(emailTemplatesConfig.appName).toBe(brand.name);
    expect(emailTemplatesConfig.appName).toBe('Revenue Radar');
    expect(emailTemplatesConfig.publicAppUrl).not.toMatch(/\/$/);
    expect(emailTemplatesConfig.colors.primary).toMatch(/^#/);
    expect(emailTemplatesConfig.containerWidth).toBe('560px');
  });
});
