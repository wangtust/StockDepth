// Domain unit tests: credits ledger pure logic via an in-memory transaction
// stub (no database). Covers validation, insufficient balance, balance caps,
// operation-key idempotency and conflict detection, ledger sequence and
// metadata passthrough.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  InsufficientCreditsError,
  mutateCredits,
  type BillingTransaction,
} from '@core/server/credits-ledger';
import { billingAccounts, creditTransactions } from '@core/db/schema';

type AccountRow = { userId: number; analysisCredits: number; ledgerSequence: number };
type ExistingRow = Record<string, unknown>;

type LedgerState = {
  accounts: AccountRow[];
  transactions: ExistingRow[];
  inserts: Array<Record<string, unknown>>;
  updates: Array<Record<string, unknown>>;
};

function stateWith(account: AccountRow | null, transactions: ExistingRow[] = []): LedgerState {
  return { accounts: account ? [account] : [], transactions, inserts: [], updates: [] };
}

// Mirrors the exact chain shapes mutateCredits/lockBillingAccounts use:
// select().from(billingAccounts).where().orderBy().for('update') and
// select().from(creditTransactions).where().limit(1), plus insert().values()
// and update().set().where().
function stubTx(state: LedgerState): BillingTransaction {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === billingAccounts) {
          return {
            where: () => ({
              orderBy: () => ({
                for: async () => state.accounts,
              }),
            }),
          };
        }
        assert.equal(table, creditTransactions);
        return {
          where: () => ({
            limit: async () => state.transactions,
          }),
        };
      },
    }),
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        state.inserts.push(values);
        return [];
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          state.updates.push(values);
        },
      }),
    }),
  } as unknown as BillingTransaction;
}

const baseInput = { userId: 1, amount: -10, reason: 'analysis_charge', operationKey: 'op-1' };

test('mutateCredits rejects zero, fractional and unsafe amounts before touching the database', async () => {
  for (const amount of [0, 1.5, -0.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
    const state = stateWith({ userId: 1, analysisCredits: 100, ledgerSequence: 0 });
    await assert.rejects(
      () => mutateCredits(stubTx(state), { ...baseInput, amount }),
      /Invalid credit amount\./,
      `expected rejection for amount=${String(amount)}`,
    );
    assert.equal(state.inserts.length, 0);
    assert.equal(state.updates.length, 0);
  }
});

test('mutateCredits requires an initialized billing account', async () => {
  const state = stateWith(null);
  await assert.rejects(() => mutateCredits(stubTx(state), baseInput), /Billing account not initialized\./);
});

test('mutateCredits throws InsufficientCreditsError without writing when balance would go negative', async () => {
  const state = stateWith({ userId: 1, analysisCredits: 5, ledgerSequence: 2 });
  await assert.rejects(() => mutateCredits(stubTx(state), baseInput), InsufficientCreditsError);
  assert.equal(state.inserts.length, 0);
  assert.equal(state.updates.length, 0);
});

test('mutateCredits applies a deduction with sequence, balance and update in one pass', async () => {
  const state = stateWith({ userId: 1, analysisCredits: 100, ledgerSequence: 3 });
  const result = await mutateCredits(stubTx(state), baseInput);
  assert.deepEqual(result, { balance: 90, applied: true });
  assert.equal(state.inserts.length, 1);
  const inserted = state.inserts[0];
  assert.equal(inserted.ledgerSequence, 4);
  assert.equal(inserted.balanceAfter, 90);
  assert.equal(inserted.operationKey, 'op-1');
  assert.deepEqual(inserted.metadata, {}, 'metadata defaults to an empty object');
  assert.equal(state.updates.length, 1);
  assert.equal((state.updates[0] as { analysisCredits: number }).analysisCredits, 90);
  assert.equal((state.updates[0] as { ledgerSequence: number }).ledgerSequence, 4);
});

test('mutateCredits applies top-ups and carries optional fields through', async () => {
  const state = stateWith({ userId: 1, analysisCredits: 0, ledgerSequence: 0 });
  const result = await mutateCredits(stubTx(state), {
    userId: 1, amount: 10, reason: 'stripe_purchase', operationKey: 'op-2',
    jobId: 9, stripeCheckoutSessionId: 'cs_123', metadata: { note: 'x' },
  });
  assert.deepEqual(result, { balance: 10, applied: true });
  const inserted = state.inserts[0];
  assert.equal(inserted.jobId, 9);
  assert.equal(inserted.stripeCheckoutSessionId, 'cs_123');
  assert.deepEqual(inserted.metadata, { note: 'x' });
});

test('mutateCredits replays an identical operation key without a second write', async () => {
  const existing: ExistingRow = {
    userId: 1, amount: -10, reason: 'analysis_charge', jobId: null,
    stripeCheckoutSessionId: null, operationKey: 'op-1',
  };
  const state = stateWith({ userId: 1, analysisCredits: 100, ledgerSequence: 7 }, [existing]);
  const result = await mutateCredits(stubTx(state), baseInput);
  assert.deepEqual(result, { balance: 100, applied: false });
  assert.equal(state.inserts.length, 0);
  assert.equal(state.updates.length, 0);
});

test('mutateCredits replays a purchase matched by Stripe session identity', async () => {
  const existing: ExistingRow = {
    userId: 1, amount: 10, reason: 'stripe_purchase', jobId: null,
    stripeCheckoutSessionId: 'cs_123', operationKey: 'other-op',
  };
  const state = stateWith({ userId: 1, analysisCredits: 40, ledgerSequence: 2 }, [existing]);
  const result = await mutateCredits(stubTx(state), {
    userId: 1, amount: 10, reason: 'stripe_purchase', operationKey: 'other-op',
    jobId: undefined, stripeCheckoutSessionId: 'cs_123',
  });
  assert.deepEqual(result, { balance: 40, applied: false });
  assert.equal(state.inserts.length, 0);
});

test('mutateCredits rejects an operation key reused with different economics', async () => {
  const existing: ExistingRow = {
    userId: 1, amount: -30, reason: 'analysis_charge', jobId: null,
    stripeCheckoutSessionId: null, operationKey: 'op-1',
  };
  const state = stateWith({ userId: 1, analysisCredits: 100, ledgerSequence: 1 }, [existing]);
  await assert.rejects(
    () => mutateCredits(stubTx(state), baseInput),
    /Credit operation key conflicts with an existing operation\./,
  );
  assert.equal(state.inserts.length, 0);
});

test('mutateCredits rejects a resulting balance above the ledger cap', async () => {
  const state = stateWith({ userId: 1, analysisCredits: 2147483640, ledgerSequence: 1 });
  await assert.rejects(
    () => mutateCredits(stubTx(state), { ...baseInput, amount: 100 }),
    /Credit balance exceeds allowed range\./,
  );
  // The exact cap value is allowed.
  const exact = stateWith({ userId: 1, analysisCredits: 2147483637, ledgerSequence: 1 });
  const result = await mutateCredits(stubTx(exact), { ...baseInput, amount: 10 });
  assert.deepEqual(result, { balance: 2147483647, applied: true });
});

test('InsufficientCreditsError is a plain Error subclass', () => {
  const error = new InsufficientCreditsError('x');
  assert.ok(error instanceof Error);
  assert.equal(error.message, 'x');
});
