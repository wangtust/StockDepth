import {
  pgTable,
  serial,
  varchar,
  text,
  timestamp,
  integer,
  bigint,
  jsonb,
  check,
  type AnyPgColumn,
  foreignKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Cross-domain reference only; drizzle resolves table references lazily, so the
// users-billing <-> analysis import cycle is safe (no dereference at module init).
import { analysisJobs } from './analysis';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  inviteCode: varchar('invite_code', { length: 6 }).unique(),
  referredByUserId: integer('referred_by_user_id').references((): AnyPgColumn => users.id),
  role: varchar('role', { length: 20 }).notNull().default('member'),
  status: varchar('status', { length: 20 }).notNull().default('active'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
}, t => [check('users_referrer_not_self', sql`${t.referredByUserId} IS NULL OR ${t.referredByUserId} <> ${t.id}`)]);

// Authoritative credit and subscription account. Opening balances describe the
// historical cutover, not invented old grants.
export const billingAccounts = pgTable('billing_accounts', {
  userId: integer('user_id').primaryKey().references(() => users.id),
  analysisCredits: integer('analysis_credits').notNull().default(0),
  ledgerSequence: bigint('ledger_sequence', { mode: 'number' }).notNull().default(0),
  ledgerOpeningBalance: integer('ledger_opening_balance').notNull().default(0),
  ledgerOpenedAt: timestamp('ledger_opened_at', { withTimezone: true }).notNull().defaultNow(),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  stripeProductId: text('stripe_product_id'),
  planName: varchar('plan_name', { length: 50 }),
  subscriptionStatus: varchar('subscription_status', { length: 40 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('billing_accounts_nonnegative', sql`${t.analysisCredits} >= 0 AND ${t.ledgerOpeningBalance} >= 0 AND ${t.ledgerSequence} >= 0 AND ${t.ledgerSequence} <= 9007199254740991`),
  uniqueIndex('billing_accounts_customer_unique').on(t.stripeCustomerId).where(sql`${t.stripeCustomerId} IS NOT NULL`),
  uniqueIndex('billing_accounts_subscription_unique').on(t.stripeSubscriptionId).where(sql`${t.stripeSubscriptionId} IS NOT NULL`),
]);

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  action: text('action').notNull(),
  timestamp: timestamp('timestamp').notNull().defaultNow(),
  ipAddress: varchar('ip_address', { length: 45 }),
});

export const creditTransactions = pgTable('credit_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  jobId: integer('job_id').references(() => analysisJobs.id),
  amount: integer('amount').notNull(),
  reason: varchar('reason', { length: 80 }).notNull(),
  stripeCheckoutSessionId: text('stripe_checkout_session_id').unique(),
  ledgerSequence: bigint('ledger_sequence', { mode: 'number' }),
  balanceAfter: integer('balance_after'),
  operationKey: varchar('operation_key', { length: 160 }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, t => [foreignKey({name:'credit_transactions_job_owner_fk',columns:[t.jobId,t.userId],foreignColumns:[analysisJobs.id,analysisJobs.userId]}),
  foreignKey({name:'credit_transactions_billing_account_fk',columns:[t.userId],foreignColumns:[billingAccounts.userId]}),
  uniqueIndex('credit_transactions_user_sequence_unique').on(t.userId,t.ledgerSequence).where(sql`${t.ledgerSequence} IS NOT NULL`),
  uniqueIndex('credit_transactions_user_operation_unique').on(t.userId,t.operationKey).where(sql`${t.operationKey} IS NOT NULL`),
  index('credit_transactions_user_id_idx').on(t.userId,t.id),
  index('credit_transactions_job_owner_idx').on(t.jobId,t.userId).where(sql`${t.jobId} IS NOT NULL`),
  check('credit_transactions_v2_balance_valid', sql`(${t.ledgerSequence} IS NULL AND ${t.balanceAfter} IS NULL) OR (${t.ledgerSequence} IS NOT NULL AND ${t.balanceAfter} IS NOT NULL AND ${t.ledgerSequence} > 0 AND ${t.ledgerSequence} <= 9007199254740991 AND ${t.balanceAfter} >= 0)`),
]);

export enum ActivityType {
  SIGN_UP = 'SIGN_UP',
  SIGN_IN = 'SIGN_IN',
  SIGN_OUT = 'SIGN_OUT',
  UPDATE_PASSWORD = 'UPDATE_PASSWORD',
  DELETE_ACCOUNT = 'DELETE_ACCOUNT',
  UPDATE_ACCOUNT = 'UPDATE_ACCOUNT',
  CREATE_TEAM = 'CREATE_TEAM',
  REMOVE_TEAM_MEMBER = 'REMOVE_TEAM_MEMBER',
  INVITE_TEAM_MEMBER = 'INVITE_TEAM_MEMBER',
  ACCEPT_INVITATION = 'ACCEPT_INVITATION',
  INVITE_CODE_REWARD = 'INVITE_CODE_REWARD',
}

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type NewActivityLog = typeof activityLogs.$inferInsert;
export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type NewCreditTransaction = typeof creditTransactions.$inferInsert;
