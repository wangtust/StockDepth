import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/drizzle';
import { llmModelConfigs as models } from '../../db/schema';

// Early feedback for the form. pinModelVersions rechecks both roles under lock.
export async function supportsModelPair(quickId: number, deepId: number) {
  const matching = (id: number, role: 'quickEnabled' | 'deepEnabled') =>
    db.select({ id: models.id }).from(models).where(and(
      eq(models.id, id), eq(models.isActive, true), isNull(models.retiredAt),
      isNull(models.unavailableReason), eq(models[role], true)
    )).limit(1);
  const [quick] = await matching(quickId, 'quickEnabled');
  const [deep] = await matching(deepId, 'deepEnabled');
  return Boolean(quick && deep);
}
