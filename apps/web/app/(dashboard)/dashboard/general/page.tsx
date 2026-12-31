import { PageHeader } from '@/components/page-header';
import { GeneralSettings } from '@/features/account/components/general-settings';

export default function GeneralPage() {
  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="General Settings"
          description="Update the name and email associated with your account."
          className="mb-6"
        />
        <GeneralSettings />
      </div>
    </section>
  );
}
