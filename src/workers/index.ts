import "dotenv/config";
import { Worker } from "bullmq";
import {
  assertDuffelFixtureAllowed,
  clampMonitoringIntervalMinutes,
  evaluateProductionReadiness,
} from "@/config/runtime";
import { getRedis } from "@/infrastructure/redis/client";
import {
  MONITOR_QUEUE,
  NOTIFICATION_QUEUE,
  SEARCH_QUEUE,
  enqueueSearchRun,
  scheduleSearchMonitoring,
} from "@/infrastructure/queue/queues";
import { prisma } from "@/infrastructure/database/prisma";
import { runSearchPipeline } from "@/modules/searches/orchestrator";
import { dispatchNotification } from "@/modules/notifications/senders";
import { logger } from "@/lib/logger";

const connection = getRedis();
const WORKER_HEARTBEAT_KEY = "worker:heartbeat";

async function ensureConnected() {
  if (connection.status !== "ready") {
    await connection.connect();
  }
}

async function startHeartbeat() {
  const beat = async () => {
    try {
      if (connection.status !== "ready") await connection.connect();
      await connection.set(WORKER_HEARTBEAT_KEY, String(Date.now()), "EX", 90);
    } catch (error) {
      logger.error("worker_heartbeat_failed", {
        stage: "WORKER",
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  };
  await beat();
  setInterval(beat, 15_000);
}

async function main() {
  assertDuffelFixtureAllowed();
  const readiness = evaluateProductionReadiness();
  if (readiness.blockers.length) {
    logger.warn("production_readiness_blockers", {
      stage: "WORKER",
      blockers: readiness.blockers,
    });
  }
  if (readiness.warnings.length) {
    logger.warn("production_readiness_warnings", {
      stage: "WORKER",
      warnings: readiness.warnings,
    });
  }

  await ensureConnected();
  await startHeartbeat();

  const searchWorker = new Worker(
    SEARCH_QUEUE,
    async (job) => {
      const { searchId, triggeredBy } = job.data as {
        searchId: string;
        triggeredBy: string;
      };
      logger.info("START", {
        stage: "WORKER",
        jobId: job.id,
        searchId,
        triggeredBy,
        queue: SEARCH_QUEUE,
      });
      try {
        const result = await runSearchPipeline(searchId, triggeredBy);
        logger.info("SUCCESS", {
          stage: "WORKER",
          jobId: job.id,
          searchId,
          status: result.status,
          searchRunId: result.searchRunId,
        });
        return result;
      } catch (error) {
        logger.error("FAILURE", {
          stage: "WORKER",
          jobId: job.id,
          searchId,
          message: error instanceof Error ? error.message : "unknown",
        });
        throw error;
      }
    },
    { connection, concurrency: 2 },
  );

  const notificationWorker = new Worker(
    NOTIFICATION_QUEUE,
    async (job) => {
      const { notificationId } = job.data as { notificationId: string };
      logger.info("START", {
        stage: "WORKER",
        jobId: job.id,
        queue: NOTIFICATION_QUEUE,
        notificationId,
      });
      await dispatchNotification(notificationId);
      logger.info("SUCCESS", {
        stage: "WORKER",
        jobId: job.id,
        queue: NOTIFICATION_QUEUE,
        notificationId,
      });
    },
    { connection, concurrency: 5 },
  );

  const monitorWorker = new Worker(
    MONITOR_QUEUE,
    async (job) => {
      const { searchId, intervalMinutes } = job.data as {
        searchId: string;
        intervalMinutes?: number;
      };
      logger.info("START", {
        stage: "WORKER",
        jobId: job.id,
        queue: MONITOR_QUEUE,
        searchId,
      });
      const search = await prisma.search.findUnique({ where: { id: searchId } });
      if (!search || !search.monitoringEnabled || search.status !== "ACTIVE") {
        logger.info("SUCCESS", {
          stage: "WORKER",
          jobId: job.id,
          searchId,
          skipped: true,
        });
        return { skipped: true };
      }
      await enqueueSearchRun(searchId, "scheduler");
      await scheduleSearchMonitoring(
        searchId,
        clampMonitoringIntervalMinutes(intervalMinutes ?? search.monitoringInterval),
      );
      logger.info("SUCCESS", {
        stage: "WORKER",
        jobId: job.id,
        searchId,
        enqueued: true,
      });
      return { enqueued: true };
    },
    { connection, concurrency: 2 },
  );

  for (const worker of [searchWorker, notificationWorker, monitorWorker]) {
    worker.on("failed", (job, err) => {
      logger.error("FAILURE", {
        stage: "WORKER",
        queue: worker.name,
        jobId: job?.id,
        message: err.message,
      });
    });
    worker.on("completed", (job) => {
      logger.debug("job_completed", { stage: "WORKER", queue: worker.name, jobId: job.id });
    });
  }

  logger.info("workers_online", {
    stage: "WORKER",
    queues: [SEARCH_QUEUE, NOTIFICATION_QUEUE, MONITOR_QUEUE],
  });
}

main().catch((error) => {
  logger.error("workers_boot_failed", {
    stage: "WORKER",
    message: error instanceof Error ? error.message : "unknown",
  });
  process.exit(1);
});
