import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Brandmark } from './Brandmark';
import { brand } from '../../config/brand';

/**
 * Smoke test for the brand lockup so a regression in the brand config or
 * Tailwind colors surfaces as a red test instead of a silently-broken
 * top bar.
 */
describe('<Brandmark />', () => {
  it('renders the wordmark by default', () => {
    render(<Brandmark />);
    expect(screen.getByText(brand.shortName)).toBeInTheDocument();
  });

  it('hides the wordmark when iconOnly', () => {
    render(<Brandmark iconOnly />);
    expect(screen.queryByText(brand.shortName)).not.toBeInTheDocument();
  });
});
