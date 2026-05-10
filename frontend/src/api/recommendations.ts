import { api } from './client';
import type { Mailer } from './mailers';

/**
 * AI-powered mailer recommender. The backend pairs a tool-using OpenAI
 * agent with the live catalog and returns a ranked subset, with a
 * one-line "why this one" per mailer.
 *
 * When AI is disabled or rate-limited, the backend falls back to a
 * static "popular mailers" pass — the response shape is identical, just
 * `aiPicked: false`.
 */

export interface RecommendInput {
  trade?: string;
  zips?: string[];
  freeText?: string;
}

export interface RecommendedMailer {
  mailer: Mailer;
  reason: string;
}

export interface RecommendResponse {
  recommendations: RecommendedMailer[];
  aiPicked: boolean;
  fallbackReason?: string;
}

export const recommendationsApi = {
  recommend: (body: RecommendInput) => api.post<RecommendResponse>('/recommendations', body),
};
