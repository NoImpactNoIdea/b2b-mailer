import { Check } from 'lucide-react';
import type { SubscriptionStatus } from '../../api/subscriptions';

interface StatusBadgeProps {
  status: SubscriptionStatus;
}

/**
 * Subscription status pill: active (green check), paused (muted), canceled (muted).
 * Driven directly by the API status enum so it stays in sync as we extend it.
 */
export const StatusBadge = ({ status }: StatusBadgeProps) => {
  if (status === 'active') {
    return (
      <span className="badge-success">
        <Check size={12} strokeWidth={3} aria-hidden="true" />
        Active
      </span>
    );
  }
  if (status === 'canceled') {
    return <span className="badge">Canceled</span>;
  }
  return <span className="badge">Paused</span>;
};
