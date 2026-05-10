import type { SignalType } from '../../models/Mailer';
import type { SignalProvider } from './types';
import { SIGNAL_DEFINITIONS } from './definitions';

/**
 * Provider registry.
 *
 * Derived from `SIGNAL_DEFINITIONS` so new signals just have to register
 * in `definitions/index.ts` — the dispatcher resolves them through here
 * automatically.
 */
const providers: Record<SignalType, SignalProvider> = Object.fromEntries(
  SIGNAL_DEFINITIONS.map((d) => [d.type, d.provider]),
) as Record<SignalType, SignalProvider>;

export const getSignalProvider = (signalType: SignalType): SignalProvider | null =>
  providers[signalType] ?? null;

export const hasSignalProvider = (signalType: SignalType): boolean => signalType in providers;

export const listRegisteredSignalTypes = (): SignalType[] => Object.keys(providers) as SignalType[];
