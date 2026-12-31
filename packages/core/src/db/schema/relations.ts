import { relations } from 'drizzle-orm';

import { users, activityLogs, creditTransactions } from './users-billing';
import { analysisJobs, analysisReports, llmModelConfigs } from './analysis';
import { watchlistItems, paperPortfolios, paperPositions, paperTrades, paperAnalysisRuns, paperTradeDecisions } from './paper';
import { adminAuditLogs } from './platform';

export const usersRelations = relations(users, ({ many }) => ({
  activityLogs: many(activityLogs),
  analysisJobs: many(analysisJobs),
  analysisReports: many(analysisReports),
  creditTransactions: many(creditTransactions),
  watchlistItems: many(watchlistItems),
  paperPortfolios: many(paperPortfolios),
  paperPositions: many(paperPositions),
  paperTrades: many(paperTrades),
  paperAnalysisRuns: many(paperAnalysisRuns),
  paperTradeDecisions: many(paperTradeDecisions),
  adminAuditLogs: many(adminAuditLogs),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, {
    fields: [activityLogs.userId],
    references: [users.id],
  }),
}));

export const analysisJobsRelations = relations(analysisJobs, ({ one, many }) => ({
  user: one(users, {
    fields: [analysisJobs.userId],
    references: [users.id],
  }),
  reports: many(analysisReports),
  creditTransactions: many(creditTransactions),

  paperAnalysisRun: many(paperAnalysisRuns),
  paperTradeDecisions: many(paperTradeDecisions),
}));

export const llmModelConfigsRelations = relations(llmModelConfigs, ({ many }) => ({
  analysisJobs: many(analysisJobs),
}));

export const analysisReportsRelations = relations(analysisReports, ({ one }) => ({
  job: one(analysisJobs, {
    fields: [analysisReports.jobId],
    references: [analysisJobs.id],
  }),
  user: one(users, {
    fields: [analysisReports.userId],
    references: [users.id],
  }),
}));

export const creditTransactionsRelations = relations(creditTransactions, ({ one }) => ({
  user: one(users, {
    fields: [creditTransactions.userId],
    references: [users.id],
  }),
  job: one(analysisJobs, {
    fields: [creditTransactions.jobId],
    references: [analysisJobs.id],
  }),
}));

export const watchlistItemsRelations = relations(watchlistItems, ({ one }) => ({
  user: one(users, {
    fields: [watchlistItems.userId],
    references: [users.id],
  }),
}));

export const paperPortfoliosRelations = relations(paperPortfolios, ({ one, many }) => ({
  user: one(users, {
    fields: [paperPortfolios.userId],
    references: [users.id],
  }),
  positions: many(paperPositions),
  trades: many(paperTrades),
  analysisRuns: many(paperAnalysisRuns),
  tradeDecisions: many(paperTradeDecisions),
}));

export const paperPositionsRelations = relations(paperPositions, ({ one, many }) => ({
  portfolio: one(paperPortfolios, {
    fields: [paperPositions.portfolioId],
    references: [paperPortfolios.id],
  }),
  user: one(users, {
    fields: [paperPositions.userId],
    references: [users.id],
  }),
  trades: many(paperTrades),
}));

export const paperTradesRelations = relations(paperTrades, ({ one }) => ({
  portfolio: one(paperPortfolios, {
    fields: [paperTrades.portfolioId],
    references: [paperPortfolios.id],
  }),
  user: one(users, {
    fields: [paperTrades.userId],
    references: [users.id],
  }),
  position: one(paperPositions, {
    fields: [paperTrades.positionId],
    references: [paperPositions.id],
  }),
}));

export const paperAnalysisRunsRelations = relations(paperAnalysisRuns, ({ one }) => ({
  portfolio: one(paperPortfolios, {
    fields: [paperAnalysisRuns.portfolioId],
    references: [paperPortfolios.id],
  }),
  user: one(users, {
    fields: [paperAnalysisRuns.userId],
    references: [users.id],
  }),
  watchlistItem: one(watchlistItems, {
    fields: [paperAnalysisRuns.watchlistItemId],
    references: [watchlistItems.id],
  }),
  analysisJob: one(analysisJobs, {
    fields: [paperAnalysisRuns.analysisJobId],
    references: [analysisJobs.id],
  }),
  tradeDecision: one(paperTradeDecisions, {
    fields: [paperAnalysisRuns.id],
    references: [paperTradeDecisions.paperAnalysisRunId],
  }),
}));

export const paperTradeDecisionsRelations = relations(paperTradeDecisions, ({ one }) => ({
  portfolio: one(paperPortfolios, {
    fields: [paperTradeDecisions.portfolioId],
    references: [paperPortfolios.id],
  }),
  user: one(users, {
    fields: [paperTradeDecisions.userId],
    references: [users.id],
  }),
  paperAnalysisRun: one(paperAnalysisRuns, {
    fields: [paperTradeDecisions.paperAnalysisRunId],
    references: [paperAnalysisRuns.id],
  }),
  analysisJob: one(analysisJobs, {
    fields: [paperTradeDecisions.analysisJobId],
    references: [analysisJobs.id],
  }),
}));

export const adminAuditLogsRelations = relations(adminAuditLogs, ({ one }) => ({
  adminUser: one(users, {
    fields: [adminAuditLogs.adminUserId],
    references: [users.id],
  }),
}));
