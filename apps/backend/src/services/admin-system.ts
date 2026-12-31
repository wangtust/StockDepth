import { writeAdminAuditLog } from '@core/server/admin';
import { upsertAnalysisConcurrencySettings } from '@core/analysis/concurrency-settings';
import { z } from 'zod';
import type { SessionUser } from '../guards';

/**
 * Admin analysis worker concurrency settings mutation. Form-style wire
 * ({ success } / { error }).
 */

const concurrencySettingsSchema = z.object({
  systemConcurrency: z.coerce.number().int().min(1).max(1000),
  userConcurrency: z.coerce.number().int().min(1).max(1000)
});

export async function updateAnalysisConcurrencySettings(admin: SessionUser, formData: FormData) {
  const settings = concurrencySettingsSchema.parse({
    systemConcurrency: formData.get('systemConcurrency'),
    userConcurrency: formData.get('userConcurrency')
  });

  const updated = await upsertAnalysisConcurrencySettings(settings);

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'analysis_worker_settings.update',
    targetType: 'analysis_worker_settings',
    metadata: {
      systemConcurrency: updated.systemConcurrency,
      userConcurrency: updated.userConcurrency
    }
  });
  return { success: 'Analysis concurrency settings updated.' };
}