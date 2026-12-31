import { PageHeader } from '@/components/page-header';
import { backendJson } from '@/lib/backend/server-api';
import {
  ActivityLog,
  type ActivityLogItem
} from '@/features/account/components/activity-log';

/**
 * Activity log: server-rendered feed; `null` payload (backend failure) is
 * distinguished from an empty feed by the feature component.
 */
export default async function ActivityPage() {
  const data = await backendJson<{ logs: ActivityLogItem[] }>(
    '/api/account/activity'
  );
  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Activity Log"
          description="A record of security-relevant events on your account."
          className="mb-6"
        />
        <ActivityLog logs={data?.logs ?? null} />
      </div>
    </section>
  );
}
