import { isAnalysisRunner } from '@core/analysis/runner-process';
import { writeAdminAuditLog } from '@core/server/admin';
import { and, eq } from 'drizzle-orm';
import { db } from '@core/db/drizzle';
import { analysisJobs } from '@core/db/schema';
import type { SessionUser } from '../guards';
import { userIdSchema } from './admin-shared';

/**
 * Admin analysis-job mutations. Form-style wire ({ success } / { error });
 * unexpected throws bubble to the route's runAdmin → 500.
 */

export async function retryAnalysisJob(admin: SessionUser, formData: FormData) {
  const jobId = userIdSchema.parse(formData.get('jobId'));

  const [job] = await db
    .update(analysisJobs)
    .set({
      status: 'queued',
      workerOwner: null, workerLeaseUntil: null,
      externalStatus: 'admin-retry-queued',
      externalPid: null,
      errorMessage: null,
      completedAt: null,
      updatedAt: new Date()
    })
    .where(and(eq(analysisJobs.id, jobId), eq(analysisJobs.status, 'failed')))
    .returning();

  if (!job) {
    return { error: 'Only failed jobs can be retried.' };
  }

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'analysis_job.retry',
    targetType: 'analysis_job',
    targetId: jobId,
    metadata: { ticker: job.ticker, userId: job.userId }
  });
  return { success: 'Job queued for retry.' };
}

export async function cancelAnalysisJob(admin: SessionUser, formData: FormData) {
  const jobId = userIdSchema.parse(formData.get('jobId'));

  const [existingJob] = await db
    .select()
    .from(analysisJobs)
    .where(eq(analysisJobs.id, jobId))
    .limit(1);

  if (!existingJob || !['queued', 'running'].includes(existingJob.status)) {
    return { error: 'Only queued or running jobs can be cancelled.' };
  }

  let killed = false;
  if (existingJob.externalPid && await isAnalysisRunner(existingJob.externalPid, existingJob.runId)) {
    try {
      process.kill(existingJob.externalPid, 'SIGTERM');
      killed = true;
    } catch {
      killed = false;
    }
  }

  const [job] = await db
    .update(analysisJobs)
    .set({
      status: 'failed',
      workerOwner: null, workerLeaseUntil: null,
      externalStatus: 'cancelled',
      errorMessage: `Cancelled by admin user #${admin.id}`,
      completedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(analysisJobs.id, jobId))
    .returning();

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'analysis_job.cancel',
    targetType: 'analysis_job',
    targetId: jobId,
    metadata: {
      ticker: job.ticker,
      previousStatus: existingJob.status,
      externalPid: existingJob.externalPid,
      killed
    }
  });
  return { success: 'Job cancelled.' };
}