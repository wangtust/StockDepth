/**
 * Portfolio valuation math (BigInt-exact, no FX conversion).
 * Missing/stale/mismatched quotes make totals incomplete rather than wrong.
 */

import {
  centsUnits,
  positionValue,
  type ValuedPosition
} from "@/features/common/market-display";
import type { PaperPayload } from "./types";

export type PortfolioValuation = {
  totalValue: bigint | null;
  positionsValue: bigint | null;
  totalPnl: bigint | null;
  complete: boolean;
};

export function computeValuation(
  payload: PaperPayload,
  currency: string,
  readFailed: boolean
): PortfolioValuation {
  const openPositions = payload.positions.filter(
    (position) => position.quantity > 0
  );
  const valuations = openPositions.map((position) =>
    positionValue(position, currency)
  );
  const complete =
    !readFailed && valuations.every((value) => value.value !== null);
  const positionsValue = complete
    ? valuations.reduce<bigint>((sum, value) => sum + value.value!, 0n)
    : null;
  const portfolio = payload.portfolio;
  const totalValue =
    portfolio && positionsValue !== null
      ? centsUnits(portfolio.cashCents) + positionsValue
      : null;
  const totalPnl =
    portfolio && totalValue !== null
      ? totalValue - centsUnits(portfolio.initialCashCents)
      : null;
  return { totalValue, positionsValue, totalPnl, complete };
}
