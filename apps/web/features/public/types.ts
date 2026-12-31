/**
 * Public analyses domain types (GET /api/public/jobs*).
 */

export type PublicJobRow = {
  publicId: string;
  ticker: string;
  tradeDate: string;
  language: string;
  depth: number;
  publishedAt: string | null;
};

export type PublicJobReport = {
  reportKey: string;
  title: string;
  content: string;
};

export type PublicJobDetail = {
  job: {
    ticker: string;
    tradeDate: string;
    language: string;
    depth: number;
  };
  reports: PublicJobReport[];
};
