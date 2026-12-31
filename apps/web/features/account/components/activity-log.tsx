import {
  AlertCircle,
  CheckCircle,
  Gift,
  Lock,
  LogOut,
  Mail,
  Settings,
  UserMinus,
  UserPlus,
  UserCog,
  type LucideIcon
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityType } from "@core/db/schema";
import { RetryError } from "@/components/retry-error";

export type ActivityLogItem = {
  id: number;
  action: string;
  timestamp: string;
  ipAddress: string | null;
};

const iconMap: Record<string, LucideIcon> = {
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
  [ActivityType.INVITE_CODE_REWARD]: Gift
};

const actionCopy: Record<string, string> = {
  [ActivityType.SIGN_UP]: "You signed up",
  [ActivityType.SIGN_IN]: "You signed in",
  [ActivityType.SIGN_OUT]: "You signed out",
  [ActivityType.UPDATE_PASSWORD]: "You changed your password",
  [ActivityType.DELETE_ACCOUNT]: "You deleted your account",
  [ActivityType.UPDATE_ACCOUNT]: "You updated your account",
  [ActivityType.CREATE_TEAM]: "Your account was initialized",
  [ActivityType.REMOVE_TEAM_MEMBER]: "You removed a member",
  [ActivityType.INVITE_TEAM_MEMBER]: "You created an invitation",
  [ActivityType.ACCEPT_INVITATION]: "You accepted an invitation",
  [ActivityType.INVITE_CODE_REWARD]: "You earned invite bonus credits"
};

function getRelativeTime(date: Date) {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return "just now";
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} minutes ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)} days ago`;
  return date.toLocaleDateString("en-US");
}

/**
 * Security-relevant account activity feed. `logs === null` means the backend
 * call failed (distinct from an empty feed) and renders the retry surface.
 */
export function ActivityLog({ logs }: { logs: ActivityLogItem[] | null }) {
  if (logs === null) {
    return <RetryError message="Activity feed unavailable." />;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {logs.length > 0 ? (
          <ul className="space-y-1">
            {logs.map((log) => {
              const Icon = iconMap[log.action] ?? Settings;
              const formattedAction =
                actionCopy[log.action] ?? "Unknown action occurred";
              const timestamp = new Date(log.timestamp);
              return (
                <li
                  key={log.id}
                  className="flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-muted/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success ring-1 ring-success/20">
                    <Icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {formattedAction}
                      {log.ipAddress && ` from IP ${log.ipAddress}`}
                    </p>
                    <p
                      className="mt-0.5 text-xs text-muted-foreground"
                      title={timestamp.toLocaleString("en-US")}
                    >
                      {getRelativeTime(timestamp)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-muted ring-1 ring-border">
              <AlertCircle className="size-6 text-muted-foreground" />
            </span>
            <h3 className="mt-5 text-base font-semibold text-foreground">
              No activity yet
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              When you perform actions like signing in or updating your account,
              they&apos;ll appear here.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
