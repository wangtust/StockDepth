'use server';

import { revalidatePath } from 'next/cache';
import { proxyToBackend } from '@/lib/backend/server-api';

type ActionResult = { success?: string; error?: string };

function revalidateAdmin() {
  revalidatePath('/admin');
  revalidatePath('/admin/users');
  revalidatePath('/admin/accounts');
  revalidatePath('/admin/jobs');
  revalidatePath('/admin/pricing');
  revalidatePath('/admin/models');
  revalidatePath('/admin/system');
}

/**
 * Admin mutations live in the backend service; these server actions forward
 * the submitted form and revalidate the admin routes on success. The backend
 * registers non-POST verbs for several mutations, so the method is explicit.
 */
async function forward(path: string, formData: FormData, method = 'POST'): Promise<ActionResult> {
  const { status, data } = await proxyToBackend(path, formData, method);
  const result = data && typeof data === 'object' ? (data as ActionResult) : { error: 'The request could not be completed.' };
  if (status >= 200 && status < 300 && result.success) {
    revalidateAdmin();
    if (path.includes('model-configs')) revalidatePath('/dashboard/analysis');
  }
  return result;
}

export async function createModelConfig(formData: FormData) {
  return forward('/api/admin/model-configs', formData);
}

export async function updateModelConfig(formData: FormData) {
  return forward('/api/admin/model-configs', formData, 'PATCH');
}

export async function deleteModelConfig(formData: FormData) {
  return forward('/api/admin/model-configs', formData, 'DELETE');
}

export async function restoreModelAvailability(formData: FormData) {
  return forward('/api/admin/model-configs/availability', formData, 'PATCH');
}

export async function updateAnalysisPricing(formData: FormData) {
  return forward('/api/admin/pricing', formData, 'PUT');
}

export async function updateAnalysisConcurrencySettings(formData: FormData) {
  return forward('/api/admin/system/concurrency', formData, 'PUT');
}

export async function setUserStatus(formData: FormData) {
  return forward('/api/admin/users/status', formData, 'PATCH');
}

export async function setUserRole(formData: FormData) {
  return forward('/api/admin/users/role', formData, 'PATCH');
}

export async function adjustUserCredits(formData: FormData) {
  return forward('/api/admin/accounts/credits', formData);
}

export async function retryAnalysisJob(formData: FormData) {
  return forward('/api/admin/jobs/retry', formData);
}

export async function cancelAnalysisJob(formData: FormData) {
  return forward('/api/admin/jobs/cancel', formData);
}
