import { api } from './client';

export interface HealthResponse {
  ok: boolean;
  uptime: number;
  timestamp: string;
  db: 'connected' | 'connecting' | 'disconnecting' | 'disconnected' | 'unknown';
}

export const healthApi = {
  check: () => api.get<HealthResponse>('/health'),
};
