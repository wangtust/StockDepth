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
 * the submitted form and revalidate the admin routes on success.
 */
async function forward(path: string, formData: FormData): Promise<ActionResult> {
  const { status, data } = await proxyToBackend(path, formData);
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
  return forward('/api/admin/model-configs', formData);
}

export async function deleteModelConfig(formData: FormData) {
  return forward('/api/admin/model-configs', formData);
}

export async function restoreModelAvailability(formData: FormData) {
  return forward('/api/admin/model-configs/availability', formData);
}

export async function updateAnalysisPricing(formData: FormData) {
  return forward('/api/admin/pricing', formData);
}

export async function updateAnalysisConcurrencySettings(formData: FormData) {
  return forward('/api/admin/system/concurrency', formData);
}

export async function setUserStatus(formData: FormData) {
  return forward('/api/admin/users/status', formData);
}

export async function setUserRole(formData: FormData) {
  return forward('/api/admin/users/role', formData);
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
