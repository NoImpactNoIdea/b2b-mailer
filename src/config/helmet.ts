import helmet from 'helmet';

export const buildHelmet = () =>
  helmet({
    // API serves JSON only; no inline scripts or page rendering, so we keep
    // strict defaults but disable CSP (better set on the static frontend host).
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
