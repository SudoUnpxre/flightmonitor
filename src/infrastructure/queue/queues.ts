import { Queue } from "bullmq";
import { clampMonitoringIntervalMinutes } from "@/config/runtime";
import { getRedis } from "@/infrastructure/redis/client";

export const SEARCH_QUEUE = "flight-search";
export const NOTIFICATION_QUEUE = "notifications";
export const MONITOR_QUEUE = "price-monitor";

function connection() {
  return getRedis();
}

let searchQueue: Queue | null = null;
let notificationQueue: Queue | null = null;
let monitorQueue: Queue | null = null;

export function getSearchQueue() {
  if (!searchQueue) {
    searchQueue = new Queue(SEARCH_QUEUE, { connection: connection() });
  }
  return searchQueue;
}

export function getNotificationQueue() {
  if (!notificationQueue) {
    notificationQueue = new Queue(NOTIFICATION_QUEUE, { connection: connection() });
  }
  return notificationQueue;
}

export function getMonitorQueue() {
  if (!monitorQueue) {
    monitorQueue = new Queue(MONITOR_QUEUE, { connection: connection() });
  }
  return monitorQueue;
}

export async function enqueueSearchRun(searchId: string, triggeredBy: string) {
  const queue = getSearchQueue();
  await queue.add(
    "run-search",
    { searchId, triggeredBy },
    {
      jobId: `search-${searchId}-${triggeredBy}-${Date.now()}`,
      removeOnComplete: 100,
      removeOnFail: 50,
      attempts: 2,
      backoff: { type: "exponential", delay: 2000 },
    },
  );
}

export async function enqueueNotification(notificationId: string) {
  const queue = getNotificationQueue();
  await queue.add(
    "send-notification",
    { notificationId },
    {
      jobId: `notif-${notificationId}`,
      removeOnComplete: 100,
      removeOnFail: 50,
      attempts: 3,
      backoff: { type: "exponential", delay: 3000 },
    },
  );
}

/**
 * Agenda monitoramento recorrente.
 * BullMQ 6: usa jobId estável + delayed re-schedule no worker após cada run,
 * evitando depender de APIs de repeatable que mudaram entre majors.
 */
export async function scheduleSearchMonitoring(
  searchId: string,
  intervalMinutes: number,
) {
  const safeInterval = clampMonitoringIntervalMinutes(intervalMinutes);
  const queue = getMonitorQueue();
  const jobId = `monitor-${searchId}`;
  const existing = await queue.getJob(jobId);
  if (existing) {
    await existing.remove().catch(() => undefined);
  }
  await queue.add(
    "monitor-search",
    { searchId, intervalMinutes: safeInterval },
    {
      jobId,
      delay: safeInterval * 60 * 1000,
      removeOnComplete: 50,
      removeOnFail: 20,
    },
  );
}

export async function unscheduleSearchMonitoring(searchId: string) {
  const queue = getMonitorQueue();
  const jobId = `monitor-${searchId}`;
  const existing = await queue.getJob(jobId);
  if (existing) {
    await existing.remove().catch(() => undefined);
  }
}
