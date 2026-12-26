import { ActivityType, type NewActivityLog, activityLogs } from '@core/db/schema';
import { db } from '@core/db/drizzle';

export async function logActivity(userId: number, type: ActivityType, ipAddress?: string) {
  const newActivity: NewActivityLog = {
    userId,
    action: type,
    ipAddress: ipAddress || ''
  };
  await db.insert(activityLogs).values(newActivity);
}
