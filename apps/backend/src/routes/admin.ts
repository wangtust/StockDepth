import { NextResponse, ApiError } from '../http';
import { requirePlatformAdminForApi } from '../services/admin';
import * as adminActions from '../services/admin-actions';
import { log } from '../logger';

async function denied(): Promise<Response | null> {
  const guard = await requirePlatformAdminForApi();
  return guard instanceof Response ? guard : null;
}

async function run(body: () => Promise<unknown>): Promise<Response> {
  try {
    return NextResponse.json(await body());
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    log('error', 'admin_action_failed', { error });
    return NextResponse.json({ error: 'The request could not be completed.' }, { status: 500 });
  }
}

export async function createModelConfig(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.createModelConfig(form));
}

export async function updateModelConfig(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.updateModelConfig(form));
}

export async function deleteModelConfig(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.deleteModelConfig(form));
}

export async function restoreModelAvailability(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.restoreModelAvailability(form));
}

export async function updateAnalysisPricing(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.updateAnalysisPricing(form));
}

export async function updateAnalysisConcurrencySettings(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.updateAnalysisConcurrencySettings(form));
}

export async function setUserStatus(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.setUserStatus(form));
}

export async function setUserRole(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.setUserRole(form));
}

export async function adjustUserCredits(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.adjustUserCredits(form));
}

export async function retryAnalysisJob(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.retryAnalysisJob(form));
}

export async function cancelAnalysisJob(request: Request): Promise<Response> {
  const blocked = await denied();
  if (blocked) return blocked;
  const form = await request.formData();
  return run(() => adminActions.cancelAnalysisJob(form));
}
