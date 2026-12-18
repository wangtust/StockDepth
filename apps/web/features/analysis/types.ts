
import { type UsageJob } from '@/components/analysis-usage';

export type Job = UsageJob & {
  id: number;
  ticker: string;
  tradeDate: string;
  realtimeData?: boolean;
  language: string;
  depth: number;
  status: string;
  visibility?: 'public' | 'private';
  publicId?: string;
  externalStatus?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  reportCount?: number;
  defaultReportKey?: string | null;
  quickModelConfigId?: number | null;
  deepModelConfigId?: number | null;
  quickModel?: string | null;
  deepModel?: string | null;
};

export type Report = {
  id: number;
  reportKey: string;
  title: string;
  content: string;
  updatedAt?: string;
};

export type JobsPayload = {
  nextCursor?: number | null;
  credits: number;
  pricing?: Partial<Record<number, number>>;
  models?: Array<{ id: number; name: string; modelName: string; provider: string; isDefault: boolean; quickEnabled: boolean; deepEnabled: boolean }>;
  jobs: Job[];
};
