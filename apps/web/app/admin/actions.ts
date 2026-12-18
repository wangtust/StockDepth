'use server';
import { saveModelVersion, readCurrentModelConfig } from '@stockdepth/core/analysis/models/model-versions';

import { adjustCreditBalance } from '@stockdepth/core/credits/admin-adjustment';
import { modelConfigWrite, encryptModelKey } from '@stockdepth/core/security/model-key';

import { isAnalysisRunner } from '@stockdepth/core/analysis/runtime/runner-process';
import { testModelConnection } from '@/server/analysis/test-model-server';
import { revalidatePath } from 'next/cache';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requirePlatformAdmin, requireSuperAdmin, writeAdminAuditLog } from '@/lib/auth/admin';
import {
  upsertAnalysisConcurrencySettings
} from '@stockdepth/core/analysis/runtime/concurrency-settings';
import { db } from '@stockdepth/core/db/drizzle';
import {
  adminAuditLogs,
  analysisPricing,
  analysisJobs,
  llmModelConfigs,
  users
} from '@stockdepth/core/db/schema';
import { getDepthLabel } from '@stockdepth/core/shared/analysis/pricing';

const userIdSchema = z.coerce.number().int().positive();
const concurrencySettingsSchema = z.object({
  systemConcurrency: z.coerce.number().int().min(1).max(1000),
  userConcurrency: z.coerce.number().int().min(1).max(1000)
});

function revalidateAdmin() {
  revalidatePath('/admin');
  revalidatePath('/admin/users');
  revalidatePath('/admin/accounts');
  revalidatePath('/admin/jobs');
  revalidatePath('/admin/pricing');
  revalidatePath('/admin/models');
  revalidatePath('/admin/system');
}

const modelPrice = z.preprocess(value => value === '' || value == null ? null : value,
  z.string().trim().regex(/^\d{1,9}(\.\d{1,6})?$/, 'Prices must be nonnegative numbers with up to six decimal places').nullable());
const priceFields = ['inputPrice', 'cachePrice', 'outputPrice'] as const;
function modelPrices(formData: FormData) {
  return Object.fromEntries(priceFields.map(field => [field, formData.get(field)]));
}
function validateModelPrices(data: Record<string, unknown>) {
  const values = priceFields.map(field => data[field]);
  if (values.some(value => value != null) && !values.every(value => value != null)) throw new Error('Enter all input, cache hit, and output prices, or leave all three blank.');
  if (values.every(value => value != null) && Number(values[1]) > Number(values[0])) throw new Error('The cache hit price cannot exceed the input price.');
}

const modelConfigSchema = z.object({
  inputPrice: modelPrice,
  cachePrice: modelPrice,
  outputPrice: modelPrice,
  name: z.string().trim().min(1).max(120),
  provider: z.enum(['openai', 'openai-compatible', 'anthropic', 'google', 'azure', 'xai', 'deepseek', 'qwen', 'qwen-us', 'qwen-cn', 'glm', 'glm-cn', 'minimax', 'minimax-cn', 'openrouter', 'ollama']),
  baseUrl: z.string().trim().max(500),
  apiKey: z.string().trim().max(1000).optional(),
  modelName: z.string().trim().min(1).max(160),
  modelOptions: z.preprocess(value => {
    if (typeof value !== 'string' || !value.trim()) return {};
    try { return JSON.parse(value); } catch { return value; }
  }, z.record(z.string(), z.union([z.string().max(100), z.number().finite(), z.boolean()]))
    .refine(options => Object.keys(options).every(key => ['temperature','top_p','max_tokens','max_retries','timeout','reasoning_effort','thinking_level','effort','seed','requests_per_minute','request_concurrency'].includes(key)), 'Unsupported model parameters')
    .refine(options => ['requests_per_minute','request_concurrency'].every(key => options[key] == null || (typeof options[key] === 'number' && options[key] > 0 && options[key] <= 10000)), 'Rate limit parameters must be numbers from 1 to 10000')),
  quickEnabled: z.coerce.boolean().optional(),
  deepEnabled: z.coerce.boolean().optional(),
  isDefault: z.coerce.boolean().optional(),
  isActive: z.coerce.boolean().optional()
});

async function clearOtherDefaultModelConfigs(configId?: number) {
  const query = db
    .update(llmModelConfigs)
    .set({ isDefault: false, updatedAt: new Date() });

  if (configId) {
    await query.where(sql`${llmModelConfigs.id} <> ${configId}`);
    return;
  }

  await query;
}

export async function createModelConfig(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const parsed = modelConfigSchema
    .extend({ apiKey: z.string().trim().min(1).max(1000) })
    .safeParse({
      ...modelPrices(formData),
      name: formData.get('name'),
      provider: formData.get('provider'),
      baseUrl: formData.get('baseUrl'),
      apiKey: formData.get('apiKey'),
      modelName: formData.get('modelName'),
      modelOptions: formData.get('modelOptions'),
      quickEnabled: formData.get('quickEnabled') === 'on',
      deepEnabled: formData.get('deepEnabled') === 'on',
      isDefault: formData.get('isDefault') === 'on',
      isActive: formData.get('isActive') === 'on'
    });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const labels: Record<string, string> = { name: 'Display name', provider: 'Provider', baseUrl: 'Base URL', apiKey: 'API Key', modelName: 'Model name', inputPrice: 'Input price', cachePrice: 'Cache hit price', outputPrice: 'Output price' };
    const field = String(issue.path[0] || 'Form');
    const detail = field.endsWith('Price') ? 'Must be a nonnegative number with up to six decimal places, or left blank.' : field === 'provider' ? 'Select a supported provider.' : 'Check for empty values or values exceeding the length limit.';
    return { error: `${labels[field] || field}: ${detail}` };
  }
  const data = parsed.data;
  try { validateModelPrices(data); }
  catch (error) { return { error: (error as Error).message }; }
  let storedData: typeof data;
  try { storedData = modelConfigWrite(data); }
  catch { return { error: 'Model key encryption is unavailable. The configuration was not saved.' }; }
  const probe = await testModelConnection(data);
  if (!probe.success) return { error: probe.error || 'The model test failed. The configuration was not saved.' };
  try {
    await db.transaction(async (tx) => {
      const {provider,baseUrl,apiKey,modelName,modelOptions,inputPrice,cachePrice,outputPrice,...identity}=storedData;
      const [row] = await tx.insert(llmModelConfigs).values(identity).returning();
      const execution={provider,baseUrl,apiKey,modelName,modelOptions,inputPrice,cachePrice,outputPrice};
      await saveModelVersion(tx,row.id,execution);
      const created={...row,...execution};
      if (data.isDefault) {
        await tx.update(llmModelConfigs).set({ isDefault: false, updatedAt: new Date() })
          .where(sql`${llmModelConfigs.id} <> ${created.id}`);
      }
      await tx.insert(adminAuditLogs).values({
        adminUserId: admin.id,
        action: 'llm_model_config.create',
        targetType: 'llm_model_config',
        targetId: created.id,
        metadata: JSON.stringify({
          name: created.name, provider: created.provider, baseUrl: created.baseUrl,
          prices: Object.fromEntries(priceFields.map(field => [field, created[field]])),
          modelName: created.modelName, modelOptions: created.modelOptions, quickEnabled: created.quickEnabled, deepEnabled: created.deepEnabled, isDefault: created.isDefault, isActive: created.isActive
        })
      });
    });
  } catch (error) {
    const code = (error as { code?: string }).code || 'unknown';
    console.error('Model config persistence failed; database error code:', code);
    return { error: 'The model test passed, but the configuration could not be saved. Try again later or ask an administrator to check the database.' };
  }
  revalidateAdmin();
  return { success: 'Model config created.' };
}

export async function updateModelConfig(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const configId = userIdSchema.parse(formData.get('configId'));
  const data = modelConfigSchema.parse({
    ...modelPrices(formData),
    name: formData.get('name'),
    provider: formData.get('provider'),
    baseUrl: formData.get('baseUrl'),
    apiKey: formData.get('apiKey') || undefined,
    modelName: formData.get('modelName'),
    modelOptions: formData.get('modelOptions'),
    quickEnabled: formData.get('quickEnabled') === 'on',
    deepEnabled: formData.get('deepEnabled') === 'on',
    isDefault: formData.get('isDefault') === 'on',
    isActive: formData.get('isActive') === 'on'
  });

  validateModelPrices(data);
  let storedApiKey: string | undefined;
  try { storedApiKey = data.apiKey ? encryptModelKey(data.apiKey) : undefined; }
  catch { return { error: 'Model key encryption is unavailable. The configuration was not saved.' }; }
  const updateValues = {
    inputPrice: data.inputPrice,
    cachePrice: data.cachePrice,
    outputPrice: data.outputPrice,

    name: data.name,
    provider: data.provider,
    baseUrl: data.baseUrl,
    modelName: data.modelName,
    modelOptions: data.modelOptions,
    quickEnabled: !!data.quickEnabled,
    deepEnabled: !!data.deepEnabled,
    isDefault: !!data.isDefault,
    isActive: !!data.isActive,
    updatedAt: new Date(),
    ...(storedApiKey ? { apiKey: storedApiKey } : {})
  };

  const updated = await db.transaction(async tx => {
    const [current] = await tx.select().from(llmModelConfigs).where(and(eq(llmModelConfigs.id,configId),isNull(llmModelConfigs.retiredAt))).for('update');
    if (!current) return null;
    const previous=await readCurrentModelConfig(tx,configId);
    if(!previous)throw new Error('Model version not found');
    const {provider,baseUrl,modelName,modelOptions,inputPrice,cachePrice,outputPrice,apiKey,...identity}=updateValues;
    const [saved] = await tx.update(llmModelConfigs).set(identity).where(eq(llmModelConfigs.id,configId)).returning();
    const execution={provider,baseUrl,modelName,modelOptions,inputPrice,cachePrice,outputPrice,apiKey:apiKey??previous.apiKey};
    await saveModelVersion(tx,saved.id,execution);
    return {...saved,...execution};
  });

  if (!updated) {
    return { error: 'Model config not found.' };
  }

  if (updated.isDefault) {
    await clearOtherDefaultModelConfigs(updated.id);
  }

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'llm_model_config.update',
    targetType: 'llm_model_config',
    targetId: updated.id,
    metadata: {
      name: updated.name,
      provider: updated.provider,
      baseUrl: updated.baseUrl,
      prices: Object.fromEntries(priceFields.map(field => [field, updated[field]])),
      modelName: updated.modelName,
      modelOptions: updated.modelOptions,
      quickEnabled: updated.quickEnabled,
      deepEnabled: updated.deepEnabled,
      isDefault: updated.isDefault,
      isActive: updated.isActive,
      apiKeyChanged: !!data.apiKey
    }
  });

  // This dynamic page reads fresh data on navigation. Keep the current editor
  // mounted so saving one model preserves all other unsaved forms.
  return { success: 'Model config updated.' };
}

export async function deleteModelConfig(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const configId = userIdSchema.parse(formData.get('configId'));
  const result = await db.transaction(async (tx) => {
    const [model] = await tx.select({ id: llmModelConfigs.id })
      .from(llmModelConfigs).where(eq(llmModelConfigs.id, configId)).for('update');
    if (!model) return { error: 'The model no longer exists. Refresh the page.' };
    const [activeJob] = await tx.select({ id: analysisJobs.id }).from(analysisJobs)
      .where(and(sql`exists (select 1 from llm_model_config_versions v where v.config_id=${configId} and v.id in (${analysisJobs.quickModelVersionId},${analysisJobs.deepModelVersionId}))`, inArray(analysisJobs.status, ['queued', 'running'])))
      .limit(1);
    if (activeJob) return { error: 'This model has queued or running jobs. Wait for them to finish before deleting it.' };
    await tx.update(llmModelConfigs)
      .set({ retiredAt: new Date(), isActive: false, isDefault: false, updatedAt: new Date() })
      .where(eq(llmModelConfigs.id, configId));
    return { success: 'The model was retired. Its configuration remains in the database.' };
  });
  if (result.error) return result;
  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'llm_model_config.retire',
    targetType: 'llm_model_config',
    targetId: configId,
    metadata: {}
  });
  revalidateAdmin();
  revalidatePath('/dashboard/analysis');
  return result;
}

export async function updateAnalysisPricing(formData: FormData) {
  const admin = await requirePlatformAdmin();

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

  revalidateAdmin();
  return { success: 'Analysis pricing updated.' };
}

export async function updateAnalysisConcurrencySettings(formData: FormData) {
  const admin = await requirePlatformAdmin();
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

  revalidateAdmin();
  return { success: 'Analysis concurrency settings updated.' };
}

export async function setUserStatus(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const userId = userIdSchema.parse(formData.get('userId'));
  const status = z.enum(['active', 'disabled']).parse(formData.get('status'));

  if (userId === admin.id) {
    return { error: 'You cannot change your own account status.' };
  }

  const [target] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!target) {
    return { error: 'User not found.' };
  }

  if (target.role === 'super_admin' && admin.role !== 'super_admin') {
    return { error: 'Only a super admin can change another super admin.' };
  }

  await db
    .update(users)
    .set({ status, updatedAt: new Date() })
    .where(eq(users.id, userId));

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'user.status.update',
    targetType: 'user',
    targetId: userId,
    metadata: { from: target.status, to: status }
  });

  revalidateAdmin();
  return { success: 'User status updated.' };
}

export async function setUserRole(formData: FormData) {
  const admin = await requireSuperAdmin();
  const userId = userIdSchema.parse(formData.get('userId'));
  const role = z.enum(['member', 'admin', 'super_admin']).parse(formData.get('role'));

  const [target] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!target) {
    return { error: 'User not found.' };
  }

  if (target.role === 'super_admin' && role !== 'super_admin') {
    const superAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'super_admin'), eq(users.status, 'active')));

    if (superAdmins.length <= 1) {
      return { error: 'At least one active super admin is required.' };
    }
  }

  await db
    .update(users)
    .set({ role, updatedAt: new Date() })
    .where(eq(users.id, userId));

  await writeAdminAuditLog({
    adminUserId: admin.id,
    action: 'user.role.update',
    targetType: 'user',
    targetId: userId,
    metadata: { from: target.role, to: role }
  });

  revalidateAdmin();
  return { success: 'User role updated.' };
}

export async function adjustUserCredits(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const targetUserId = userIdSchema.parse(formData.get('userId'));
  const amount = z.coerce.number().int().min(-100000).max(100000).parse(formData.get('amount'));
  const note = z.string().trim().max(200).optional().parse(formData.get('note') || undefined);

  try {
    const result = await adjustCreditBalance(admin.id,targetUserId,amount,note);
    if (result.error) return result;
    revalidateAdmin();
    return result;
  } catch { return {error:'Credit adjustment failed. The balance and ledger are unchanged. Try again later.'}; }
}

export async function retryAnalysisJob(formData: FormData) {
  const admin = await requirePlatformAdmin();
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

  revalidateAdmin();
  return { success: 'Job queued for retry.' };
}

export async function cancelAnalysisJob(formData: FormData) {
  const admin = await requirePlatformAdmin();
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

  revalidateAdmin();
  return { success: 'Job cancelled.' };
}

export async function restoreModelAvailability(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const configId = userIdSchema.parse(formData.get('configId'));
  const config = await readCurrentModelConfig(db,configId);
  if (!config || config.retiredAt) return {error:'Model config not found.'};
  const probe = await testModelConnection(config);
  if (!probe.success) return {error:probe.error || 'The model test failed. The model remains unavailable.'};
  const restored = await db.transaction(async tx => {
    const [current] = await tx.select().from(llmModelConfigs).where(eq(llmModelConfigs.id,configId)).for('update');
    if (!current || current.retiredAt || current.currentVersionId!==config.currentVersionId || current.updatedAt.getTime()!==config.updatedAt.getTime() || current.unavailableAt?.getTime()!==config.unavailableAt?.getTime()) return false;
    await tx.update(llmModelConfigs).set({unavailableReason:null,unavailableAt:null,availabilityCheckedAt:new Date()}).where(eq(llmModelConfigs.id,configId));
    return true;
  });
  if (!restored) return {error:'The model configuration or status has changed. Refresh and test again.'};
  await writeAdminAuditLog({adminUserId:admin.id,action:'llm_model_config.restore_availability',targetType:'llm_model_config',targetId:configId,metadata:{modelName:config.modelName}});
  revalidatePath('/admin/models');revalidatePath('/dashboard/analysis');
  return {success:'The model test passed. Availability has been restored.'};
}
