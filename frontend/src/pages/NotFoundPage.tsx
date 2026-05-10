import { Radar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { ui } from '../lib/copy';

export const NotFoundPage = () => {
  const { status } = useAuth();
  const authed = status === 'authenticated';
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-5 pb-16 pt-12 text-center sm:px-8">
      <span
        aria-hidden="true"
        className="mb-6 flex h-[88px] w-[88px] items-center justify-center rounded-full border border-border bg-muted text-primary"
      >
        <Radar size={40} strokeWidth={1.5} />
      </span>
      <p className="font-display mb-2 text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Error 404
      </p>
      <h1 className="font-display text-[clamp(2rem,4vw,2.75rem)] font-bold leading-tight tracking-tight text-foreground">
        Nothing on the radar.
      </h1>
      <p className="mb-8 mt-4 max-w-md text-foreground/80">
        We couldn&apos;t find the page you were looking for. Maybe it moved, or maybe it never
        existed.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn">
          Back to home
        </Link>
        {authed ? (
          <Link to="/dashboard" className="btn-secondary">
            Go to your radar
          </Link>
        ) : (
          <Link to="/mailers" className="btn-secondary">
            {ui.browseCta}
          </Link>
        )}
      </div>
    </div>
  );
};
