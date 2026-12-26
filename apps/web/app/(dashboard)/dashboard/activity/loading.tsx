import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ActivityPageSkeleton() {
  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-slate-950 lg:text-2xl">
            Activity Log
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A record of security-relevant events on your account.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1" aria-hidden="true">
              {[0, 1, 2].map((index) => (
                <div key={index} className="flex items-center gap-4 rounded-lg px-2 py-3">
                  <span className="size-10 shrink-0 animate-pulse rounded-full bg-slate-100" />
                  <span className="min-w-0 flex-1">
                    <span className="block h-3.5 w-2/5 animate-pulse rounded bg-slate-100" />
                    <span className="mt-2 block h-3 w-1/5 animate-pulse rounded bg-slate-100" />
                  </span>
                </div>
              ))}
            </div>
            <span className="sr-only">Loading activity…</span>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
