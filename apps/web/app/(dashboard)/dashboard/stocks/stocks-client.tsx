/**
 * Frozen entry point for the stocks surfaces.
 * The CI suites bundle this path and import { StocksClient,
 * StockDetailClient } by name; implementations live in
 * features/stocks/components (list + detail + decision history).
 */
export { StocksClient } from "@/features/stocks/components/stocks-list";
export { StockDetailClient } from "@/features/stocks/components/stock-detail";
