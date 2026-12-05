import { enqueueSearchRun } from "@/infrastructure/queue/queues";
import { isWorkerOnline } from "@/infrastructure/queue/worker-status";
import { logger } from "@/lib/logger";
import { runSearchPipeline } from "@/modules/searches/orchestrator";

export type SearchDispatchResult =
  | { mode: "queued" }
  | { mode: "inline"; result: Awaited<ReturnType<typeof runSearchPipeline>> };

/**
 * Enfileira no worker se ele estiver online; senão executa inline na request.
 * Evita buscas "fantasmas" quando Redis aceita jobs mas não há consumer (free tier).
 */
export async function dispatchSearchRun(
  searchId: string,
  triggeredBy: string,
): Promise<SearchDispatchResult> {
  const workerOnline = await isWorkerOnline();
  if (workerOnline) {
    await enqueueSearchRun(searchId, triggeredBy);
    return { mode: "queued" };
  }

  logger.info("search_inline_fallback", {
    stage: "DISPATCH",
    searchId,
    triggeredBy,
    reason: "worker_offline",
  });
  const result = await runSearchPipeline(searchId, `${triggeredBy}-inline`);
  return { mode: "inline", result };
}
