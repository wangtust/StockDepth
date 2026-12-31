import { ModelAvailabilityButton } from './model-availability-button';
import { ModelCreateForm } from './model-create-form';
import { ModelConfigCard } from './model-config-card';
import { ModelActionsMenu } from './model-actions-menu';
import { ModelEditForm, ModelSaveButton } from './model-edit-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/page-header';
import { requirePlatformAdmin } from '@/lib/auth/admin';
import { backendJson } from '@/lib/backend/server-api';
import { formatAdminDateTime, StatusBadge } from '@/app/admin/_components/admin-ui';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ saved?: string; created?: string }>;
};

export default async function AdminModelsPage({ searchParams }: PageProps) {
  await requirePlatformAdmin();
  const { saved, created } = await searchParams;
  const modelsData = await backendJson<{ configs: Array<Record<string, unknown> & { apiKeyMasked?: string }> }>('/api/admin/models');
  const configs = (modelsData?.configs ?? []) as Array<Record<string, unknown> & { apiKeyMasked?: string; id: number; name: string; provider: string; modelName: string; quickEnabled: boolean; deepEnabled: boolean; isDefault: boolean; isActive: boolean; unavailableReason: string | null; unavailableAt: string | null; updatedAt: string; baseUrl: string; modelOptions: Record<string, string | number | boolean>; inputPrice: string | null; cachePrice: string | null; outputPrice: string | null; apiKey: string }>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Models"
        description="Configure the models, endpoints, and prices available to users. Expand a model to edit it."
      />

      {(saved === '1' || created === '1') && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {created === '1' ? 'Model config created successfully.' : 'Model config saved successfully.'}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add Model Config</CardTitle>
        </CardHeader>
        <CardContent>
          <ModelConfigForm requireApiKey />
        </CardContent>
      </Card>

      <div className="space-y-4">
        {configs.map((config) => (
          <div key={config.id} className="relative">
            <ModelActionsMenu configId={config.id} />
            <ModelConfigCard configId={config.id} summary={
              <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <span>
                  <span className="font-semibold">{config.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {config.provider} · {config.modelName} · {config.quickEnabled && 'Quick'}{config.quickEnabled && config.deepEnabled && ' / '}{config.deepEnabled && 'Deep'}
                  </span>
                </span>
                <span className="flex gap-2">
                  {config.isDefault && <StatusBadge status="default" />}
                  {config.unavailableReason === 'quota_exhausted' ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">Insufficient quota · Unavailable</span> : <StatusBadge status={config.isActive ? 'active' : 'disabled'} />}
                </span>
              </span>
            }>
                {config.unavailableReason === 'quota_exhausted' && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3"><ModelAvailabilityButton configId={config.id} />{config.unavailableAt && <p className="mt-2 text-xs text-amber-800">Marked unavailable: {formatAdminDateTime(config.unavailableAt)}</p>}</div>}
                <ModelConfigForm
                  config={{
                    ...config,
                    apiKeyLabel: config.apiKeyMasked || 'not set',
                    updatedAtLabel: formatAdminDateTime(config.updatedAt)
                  }}
                />
            </ModelConfigCard>
          </div>
        ))}
      </div>
    </div>
  );
}

function ModelConfigForm({
  config,
  requireApiKey = false
}: {
  config?: {
    id: number;
    name: string;
    provider: string;
    baseUrl: string;
    modelName: string;
    modelOptions: Record<string, string | number | boolean>;
    quickEnabled: boolean;
    deepEnabled: boolean;
    isDefault: boolean;
    isActive: boolean;
    inputPrice: string | null;
    cachePrice: string | null;
    outputPrice: string | null;
    apiKeyLabel: string;
    updatedAtLabel: string;
  };
  requireApiKey?: boolean;
}) {
  const isNewConfig = !config;

  const fields = (
    <>
      {config && <input type="hidden" name="configId" value={config.id} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Field label="Name" name="name" defaultValue={config?.name} required />
        <label className="block space-y-2 text-sm">
          <span>Provider</span>
          <Select name="provider" defaultValue={config?.provider || 'qwen'} required>
            {config && !['openai', 'openai-compatible', 'anthropic', 'google', 'azure', 'xai', 'deepseek', 'qwen', 'qwen-us', 'qwen-cn', 'glm', 'glm-cn', 'minimax', 'minimax-cn', 'openrouter', 'ollama'].includes(config.provider) && (
              <option value={config.provider} disabled>{config.provider} (unsupported; select another provider)</option>
            )}
            {['openai', 'openai-compatible', 'anthropic', 'google', 'azure', 'xai', 'deepseek', 'qwen', 'qwen-us', 'qwen-cn', 'glm', 'glm-cn', 'minimax', 'minimax-cn', 'openrouter', 'ollama'].map((provider) => (
              <option key={provider} value={provider}>{provider}</option>
            ))}
          </Select>
        </label>
        <p className="text-xs text-muted-foreground">For OpenAI-compatible endpoints, select openai-compatible and enter the provider name in Name.</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="quickEnabled" defaultChecked={config?.quickEnabled ?? true} className="size-4 rounded border-slate-300 accent-emerald-600" />Available for Quick</label><label className="flex items-center gap-2"><input type="checkbox" name="deepEnabled" defaultChecked={config?.deepEnabled ?? true} className="size-4 rounded border-slate-300 accent-emerald-600" />Available for Deep</label></div>
        <Field
          label="Base URL"
          name="baseUrl"
          defaultValue={
            isNewConfig
              ? 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
              : config.baseUrl
          }
          placeholder="For example, https://tokenhub.tencentmaas.com/v1; omit /chat/completions"
        />
        <Field
          label={config ? `API Key (${config.apiKeyLabel})` : 'API Key'}
          name="apiKey"
          type="password"
          placeholder={config ? 'Leave blank to keep existing key' : ''}
          required={requireApiKey}
        />
        <Field label="Model name (API identifier)" name="modelName" defaultValue={config?.modelName} placeholder="For example, hy3 or glm-5.3" required />
        <label className="block space-y-2 text-sm lg:col-span-2"><span>Advanced model options (optional)</span><textarea name="modelOptions" defaultValue={JSON.stringify(Object.fromEntries(Object.entries(config?.modelOptions ?? {}).filter(([key]) => !['requests_per_minute', 'request_concurrency'].includes(key))), null, 2)} className="min-h-24 w-full rounded-lg border border-input bg-card p-3 font-mono text-xs shadow-xs transition-[color,box-shadow,border-color] outline-none hover:border-border/70 focus-visible:border-emerald-500 focus-visible:ring-[3px] focus-visible:ring-emerald-500/25" placeholder={'For example, {"reasoning_effort":"high","max_tokens":4096}'} /><span className="block text-xs text-muted-foreground">Supported options: temperature, top_p, max_tokens, timeout, max_retries, reasoning_effort, thinking_level, effort, and seed. The system manages request frequency and concurrency automatically.</span></label>
      </div>

      <fieldset className="rounded-xl border border-border p-4">
        <legend className="px-2 text-sm font-medium">Model pricing (CNY per million tokens)</legend>
        <p className="mb-3 text-xs text-muted-foreground">Fill in all prices or leave them all blank. Use 0 for free usage. Price changes do not affect previously recorded calls.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Input" name="inputPrice" type="number" defaultValue={config?.inputPrice ?? ''} />
          <Field label="Cache hit" name="cachePrice" type="number" defaultValue={config?.cachePrice ?? ''} />
          <Field label="Output" name="outputPrice" type="number" defaultValue={config?.outputPrice ?? ''} />
        </div>
      </fieldset>

      {config?.updatedAtLabel && (
        <p className="text-xs text-muted-foreground tabular">Last updated {config.updatedAtLabel}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              name="isDefault"
              defaultChecked={config?.isDefault ?? !config}
              className="size-4 rounded border-slate-300 accent-emerald-600"
            />
            Default
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={config?.isActive ?? true}
              className="size-4 rounded border-slate-300 accent-emerald-600"
            />
            Active
          </label>
        </div>
        {config ? <ModelSaveButton /> : <Button type="submit" variant="brand" className="rounded-lg">Test and add model</Button>}
      </div>
    </>
  );
  return config ? <ModelEditForm>{fields}</ModelEditForm> : <ModelCreateForm>{fields}</ModelCreateForm>;
}

function Field({
  label,
  name,
  type = 'text',
  defaultValue,
  placeholder,
  required
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <Input
        name={name}
        type={type}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? '0.000001' : undefined}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="mt-2"
        required={required}
      />
    </label>
  );
}
