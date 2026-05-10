import { Link } from 'react-router-dom';
import { Brandmark } from './Brandmark';
import { brand } from '../../config/brand';

/**
 * Site footer. Brand mark on the left, copyright on the right. Used across
 * landing, dashboard, account, and 404. Pure presentation.
 */
export const Footer = () => {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="mx-auto flex max-w-[1120px] flex-col items-start justify-between gap-4 px-5 py-10 sm:flex-row sm:items-center sm:px-8">
        <Brandmark />
        <div className="flex flex-col gap-2 text-sm text-muted-foreground sm:items-end">
          <p>
            © {year} {brand.name}. Built for the trades.
          </p>
          <nav aria-label="Legal" className="flex gap-4">
            <Link to="/privacy" className="hover:text-foreground hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-foreground hover:underline">
              Terms
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
};
