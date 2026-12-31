import { writeAdminAuditLog } from '@core/server/admin';
import { getDepthLabel } from '@core/analysis/pricing';
import { z } from 'zod';
import { db } from '@core/db/drizzle';
import { analysisPricing } from '@core/db/schema';
import type { SessionUser } from '../guards';

/**
 * Admin analysis-pricing mutation. Form-style wire ({ success } / { error }).
 * NOTE: the three per-depth upserts remain non-transactional (faithful port);
 * wrapping them atomically is tracked as audit P-11, not changed here.
 */
export async function updateAnalysisPricing(admin: SessionUser, formData: FormData) {
  const prices = [
    {
      depth: 1,
      label: getDepthLabel(1),
      creditCost: z.coerce.number().int().min(1).max(1000).parse(formData.get('depth1'))
    },
    {
      depth: 3,
      label: getDepthLabel(3),
      creditCost: z.coerce.number().int().min(1).max(1000).parse(formData.get('depth3'))
    },
    {
      depth: 5,
      label: getDepthLabel(5),
      creditCost: z.coerce.number().int().min(1).max(1000).parse(formData.get('depth5'))
    }
  ];

  for (const price of prices) {
    await db
      .insert(analysisPricing)
      .values({ ...price, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: analysisPricing.depth,
        set: {
          label: price.label,
          creditCost: price.creditCost,
          updatedAt: new Date()
        }
      });
  }

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'analysis_pricing.update',
    targetType: 'analysis_pricing',
    metadata: {
      prices: Object.fromEntries(prices.map((price) => [price.depth, price.creditCost]))
    }
  });
  return { success: 'Analysis pricing updated.' };
}