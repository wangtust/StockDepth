import { NextResponse } from '../http';
import { requireAdmin, requireSuperAdmin } from '../guards';
import { AppError } from '../errors';
import { log } from '../logger';
import * as adminModelConfigs from '../services/admin-model-configs';
import * as adminUsers from '../services/admin-users';
import * as adminJobs from '../services/admin-jobs';
import * as adminPricing from '../services/admin-pricing';
import * as adminSystem from '../services/admin-system';

/**
 * Admin mutation routes (sub-batch 2). Form-style frozen wire: the domain
 * services return { success } / { error } result objects, rendered as 200. The
 * guard runs before this wrapper (403 for anonymous/non-admin via the global
 * handler; role change is super-only). An unexpected service throw is the
 * frozen 500 message, not the generic internal-error text.
 */
async function runAdmin(body: () => Promise<unknown>): Promise<Response> {
  try {
    return NextResponse.json(await body());
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    log('error', 'admin_action_failed', { error });
    return NextResponse.json({ error: 'The request could not be completed.' }, { status: 500 });
  }
}

export async function createModelConfig(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminModelConfigs.createModelConfig(admin, form));
}

export async function updateModelConfig(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminModelConfigs.updateModelConfig(admin, form));
}

export async function deleteModelConfig(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminModelConfigs.deleteModelConfig(admin, form));
}

export async function restoreModelAvailability(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminModelConfigs.restoreModelAvailability(admin, form));
}

export async function updateAnalysisPricing(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminPricing.updateAnalysisPricing(admin, form));
}

export async function updateAnalysisConcurrencySettings(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminSystem.updateAnalysisConcurrencySettings(admin, form));
}

export async function setUserStatus(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminUsers.setUserStatus(admin, form));
}

export async function setUserRole(request: Request): Promise<Response> {
  const admin = await requireSuperAdmin();
  const form = await request.formData();
  return runAdmin(() => adminUsers.setUserRole(admin, form));
}

export async function adjustUserCredits(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminUsers.adjustUserCredits(admin, form));
}

export async function retryAnalysisJob(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminJobs.retryAnalysisJob(admin, form));
}

export async function cancelAnalysisJob(request: Request): Promise<Response> {
  const admin = await requireAdmin();
  const form = await request.formData();
  return runAdmin(() => adminJobs.cancelAnalysisJob(admin, form));
}