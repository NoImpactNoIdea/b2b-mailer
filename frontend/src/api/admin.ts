import { api } from './client';
import type { Mailer } from './mailers';

/**
 * Admin-only API surface. The backend enforces `requireRole('admin')`
 * on every route under /api/admin; the frontend additionally guards
 * the routes with `<RequireAdmin>` so non-admins never see the UI.
 */

export interface AIBudgetSnapshot {
  day: string;
  tokensUsed: number;
  capacity: number;
}

export interface MailerDraft {
  id: string;
  slug: string;
  name: string;
  description: string;
  vertical: Mailer['vertical'];
  signalType: Mailer['signalType'];
  cadenceMinutes: number;
  configSchemaJSON: Record<string, unknown> | null;
  status: 'draft' | 'promoted' | 'discarded';
  promotedMailerId: string | null;
  promptSummary: string;
  transcript: Array<{
    name: string;
    args: unknown;
    result: unknown;
    durationMs: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface DesignDraftInput {
  prompt: string;
  verticalHint?: string;
}

export const adminApi = {
  getAiBudget: () => api.get<AIBudgetSnapshot>('/admin/ai/budget'),

  designDraft: (body: DesignDraftInput) =>
    api.post<{ draft: MailerDraft; transcript: MailerDraft['transcript'] }>(
      '/admin/mailers/draft',
      body,
      { successMessage: 'Mailer draft created.' },
    ),

  listDrafts: () => api.get<{ drafts: MailerDraft[] }>('/admin/mailers/drafts'),

  promoteDraft: (id: string, opts: { active?: boolean; aiEnrichmentEnabled?: boolean } = {}) =>
    api.post<{ mailer: Mailer; draft: MailerDraft }>(
      `/admin/mailers/drafts/${encodeURIComponent(id)}/promote`,
      opts,
      { successMessage: 'Draft promoted to live mailer.' },
    ),

  discardDraft: (id: string) =>
    api.post<{ draft: MailerDraft }>(
      `/admin/mailers/drafts/${encodeURIComponent(id)}/discard`,
      undefined,
      { successMessage: 'Draft discarded.' },
    ),
};
