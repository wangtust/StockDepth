import { PageHeader } from '@/components/page-header';
import { SecuritySettings } from '@/features/account/components/security-settings';

export default function SecurityPage() {
  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Security Settings"
          description="Manage your password and account deletion options."
          className="mb-6"
        />
        <SecuritySettings />
      </div>
    </section>
  );
}
