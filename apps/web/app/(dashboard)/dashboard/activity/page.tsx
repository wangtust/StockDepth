import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';
import {
  Settings,
  LogOut,
  UserPlus,
  Lock,
  UserCog,
  AlertCircle,
  UserMinus,
  Mail,
  CheckCircle,
  Gift,
  type LucideIcon,
} from 'lucide-react';
import { ActivityType } from '@core/db/schema';
import { backendJson } from '@/lib/backend/server-api';

const iconMap: Record<ActivityType, LucideIcon> = {
  [ActivityType.SIGN_UP]: UserPlus,
  [ActivityType.SIGN_IN]: UserCog,
  [ActivityType.SIGN_OUT]: LogOut,
  [ActivityType.UPDATE_PASSWORD]: Lock,
  [ActivityType.DELETE_ACCOUNT]: UserMinus,
  [ActivityType.UPDATE_ACCOUNT]: Settings,
  [ActivityType.CREATE_TEAM]: UserPlus,
  [ActivityType.REMOVE_TEAM_MEMBER]: UserMinus,
  [ActivityType.INVITE_TEAM_MEMBER]: Mail,
  [ActivityType.ACCEPT_INVITATION]: CheckCircle,
  [ActivityType.INVITE_CODE_REWARD]: Gift,
};

function getRelativeTime(date: Date) {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return 'just now';
  if (diffInSeconds < 3600)
    return `${Math.floor(diffInSeconds / 60)} minutes ago`;
  if (diffInSeconds < 86400)
    return `${Math.floor(diffInSeconds / 3600)} hours ago`;
  if (diffInSeconds < 604800)
    return `${Math.floor(diffInSeconds / 86400)} days ago`;
  return date.toLocaleDateString('en-US');
}

function formatAction(action: ActivityType): string {
  switch (action) {
    case ActivityType.SIGN_UP:
      return 'You signed up';
    case ActivityType.SIGN_IN:
      return 'You signed in';
    case ActivityType.SIGN_OUT:
      return 'You signed out';
    case ActivityType.UPDATE_PASSWORD:
      return 'You changed your password';
    case ActivityType.DELETE_ACCOUNT:
      return 'You deleted your account';
    case ActivityType.UPDATE_ACCOUNT:
      return 'You updated your account';
    case ActivityType.CREATE_TEAM:
      return 'Your account was initialized';
    case ActivityType.REMOVE_TEAM_MEMBER:
      return 'You removed a member';
    case ActivityType.INVITE_TEAM_MEMBER:
      return 'You created an invitation';
    case ActivityType.ACCEPT_INVITATION:
      return 'You accepted an invitation';
    case ActivityType.INVITE_CODE_REWARD:
      return 'You earned invite bonus credits';
    default:
      return 'Unknown action occurred';
  }
}

export default async function ActivityPage() {
  const data = await backendJson<{ logs: Array<{ id: number; action: string; timestamp: string; ipAddress: string | null }> }>('/api/account/activity');
  const logs = (data?.logs || []) as Array<{ id: number; action: ActivityType; timestamp: string; ipAddress: string | null }>;

  return (
    <section className="flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Activity Log"
          description="A record of security-relevant events on your account."
          className="mb-6"
        />
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length > 0 ? (
              <ul className="space-y-1">
                {logs.map((log) => {
                  const Icon = iconMap[log.action as ActivityType] || Settings;
                  const formattedAction = formatAction(
                    log.action as ActivityType
                  );

                  return (
                    <li
                      key={log.id}
                      className="flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                        <Icon className="size-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-950">
                          {formattedAction}
                          {log.ipAddress && ` from IP ${log.ipAddress}`}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {getRelativeTime(new Date(log.timestamp))}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-slate-50 ring-1 ring-slate-100">
                  <AlertCircle className="size-6 text-slate-400" />
                </span>
                <h3 className="mt-5 text-base font-semibold text-slate-950">
                  No activity yet
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                  When you perform actions like signing in or updating your
                  account, they'll appear here.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
